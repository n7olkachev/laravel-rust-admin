//! What the dashboard shows: stats, charts, and short tables.

use std::collections::BTreeMap;
use std::future::Future;
use std::marker::PhantomData;

use futures_util::future::BoxFuture;
use laravel::http::Request;

use crate::protocol::{
    BadgeColor, ChartPointDto, ChartStyle, ColumnAlign, DashboardWidgetDto, TableWidgetColumnDto, TableWidgetRowDto,
    TrendDirection,
};

/// A widget on the panel's dashboard, built again each time the dashboard loads.
///
/// Most widgets are a function given to [`AdminPanel::widget_fn`](crate::AdminPanel::widget_fn).
/// Implement the trait for a widget that carries settings of its own:
///
/// ```ignore
/// struct SignupsThisWeek { plan: Plan }
///
/// impl DashboardWidget for SignupsThisWeek {
///     async fn resolve(&self, _request: &Request) -> laravel::Result<DashboardWidgetDto> {
///         let count = User::query().filter(User::plan.eq(self.plan)).count().await?;
///         Ok(StatWidget::new("signups", "Signups", count.to_string()).build())
///     }
/// }
/// ```
pub trait DashboardWidget: Send + Sync + 'static {
    /// Builds the widget for this request.
    fn resolve(&self, request: &Request) -> impl Future<Output = laravel::Result<DashboardWidgetDto>> + Send;
}

/// A [`DashboardWidget`] behind a pointer, which the panel keeps a list of.
pub(crate) trait ErasedWidget: Send + Sync {
    fn resolve<'a>(&'a self, request: &'a Request) -> BoxFuture<'a, laravel::Result<DashboardWidgetDto>>;
}

impl<W: DashboardWidget> ErasedWidget for W {
    fn resolve<'a>(&'a self, request: &'a Request) -> BoxFuture<'a, laravel::Result<DashboardWidgetDto>> {
        Box::pin(DashboardWidget::resolve(self, request))
    }
}

/// A widget that is a function of nothing, for [`AdminPanel::widget_fn`](crate::AdminPanel::widget_fn).
pub(crate) struct FnWidget<F>(pub(crate) F);

impl<F, Fut, W> DashboardWidget for FnWidget<F>
where
    F: Fn() -> Fut + Send + Sync + 'static,
    Fut: Future<Output = laravel::Result<W>> + Send,
    W: Into<DashboardWidgetDto>,
{
    async fn resolve(&self, _request: &Request) -> laravel::Result<DashboardWidgetDto> {
        Ok((self.0)().await?.into())
    }
}

/// A widget that is a function of the request, for
/// [`AdminPanel::widget_for_request`](crate::AdminPanel::widget_for_request).
pub(crate) struct RequestWidget<F, W>(pub(crate) F, pub(crate) PhantomData<fn() -> W>);

impl<F, W> DashboardWidget for RequestWidget<F, W>
where
    F: for<'a> crate::panel::RequestFn<'a, W>,
    W: Into<DashboardWidgetDto> + 'static,
{
    async fn resolve(&self, request: &Request) -> laravel::Result<DashboardWidgetDto> {
        Ok(self.0.call(request).await?.into())
    }
}

/// A number on the dashboard, such as this month's revenue, with what you choose to show around
/// it: how it changed, its recent history, and a link to where it comes from.
#[derive(Debug, Clone)]
pub struct StatWidget {
    id: String,
    label: String,
    value: String,
    description: Option<String>,
    trend: Option<String>,
    trend_direction: Option<TrendDirection>,
    icon: Option<String>,
    color: BadgeColor,
    sparkline: Vec<f64>,
    href: Option<String>,
    col_span: u8,
}

impl StatWidget {
    /// A stat with an `id` that is unique on the dashboard, a label, and the value to show,
    /// already formatted.
    #[must_use]
    pub fn new(id: impl Into<String>, label: impl Into<String>, value: impl Into<String>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            value: value.into(),
            description: None,
            trend: None,
            trend_direction: None,
            icon: None,
            color: BadgeColor::Zinc,
            sparkline: Vec::new(),
            href: None,
            col_span: 1,
        }
    }

    /// Adds a line of context under the value, such as `vs. last month`.
    #[must_use]
    pub fn description(mut self, description: impl Into<String>) -> Self {
        self.description = Some(description.into());
        self
    }

    /// Shows how the value changed, such as `+12%`, colored by its direction.
    #[must_use]
    pub fn trend(mut self, trend: impl Into<String>, direction: TrendDirection) -> Self {
        self.trend = Some(trend.into());
        self.trend_direction = Some(direction);
        self
    }

    /// Sets the icon in the card's corner, by name.
    #[must_use]
    pub fn icon(mut self, icon: impl Into<String>) -> Self {
        self.icon = Some(icon.into());
        self
    }

    /// Sets the color of the sparkline.
    #[must_use]
    pub fn color(mut self, color: BadgeColor) -> Self {
        self.color = color;
        self
    }

    /// Draws the stat's recent history as a line across the card, oldest point first.
    #[must_use]
    pub fn sparkline(mut self, points: impl IntoIterator<Item = f64>) -> Self {
        self.sparkline = points.into_iter().collect();
        self
    }

    /// Makes the card a link to a path inside the panel, such as `/resources/orders`.
    #[must_use]
    pub fn href(mut self, href: impl Into<String>) -> Self {
        self.href = Some(href.into());
        self
    }

    /// Sets how many of the dashboard's four columns the card spans. A stat spans one.
    #[must_use]
    pub fn col_span(mut self, span: u8) -> Self {
        self.col_span = span.clamp(1, 4);
        self
    }

    /// Finishes the widget.
    #[must_use]
    pub fn build(self) -> DashboardWidgetDto {
        DashboardWidgetDto::Stat {
            id: self.id,
            label: self.label,
            value: self.value,
            description: self.description,
            trend: self.trend,
            trend_direction: self.trend_direction,
            icon: self.icon,
            color: self.color,
            sparkline: self.sparkline,
            href: self.href,
            col_span: self.col_span,
        }
    }
}

impl From<StatWidget> for DashboardWidgetDto {
    fn from(widget: StatWidget) -> Self {
        widget.build()
    }
}

/// Fluent builder for a dashboard chart widget (bar, area, or horizontal breakdown).
#[derive(Debug, Clone)]
pub struct ChartWidget {
    id: String,
    title: String,
    subtitle: Option<String>,
    style: ChartStyle,
    points: Vec<ChartPointDto>,
    value_prefix: Option<String>,
    value_suffix: Option<String>,
    col_span: u8,
}

impl ChartWidget {
    /// A chart with an `id` that is unique on the dashboard, a title, and a style. It spans two
    /// of the dashboard's four columns unless you set [`col_span`](Self::col_span).
    #[must_use]
    pub fn new(id: impl Into<String>, title: impl Into<String>, style: ChartStyle) -> Self {
        Self {
            id: id.into(),
            title: title.into(),
            subtitle: None,
            style,
            points: Vec::new(),
            value_prefix: None,
            value_suffix: None,
            col_span: 2,
        }
    }

    /// Adds a line under the chart's title.
    #[must_use]
    pub fn subtitle(mut self, subtitle: impl Into<String>) -> Self {
        self.subtitle = Some(subtitle.into());
        self
    }

    /// Adds a point, drawn in the chart's main color. Points are drawn in the order you add them.
    #[must_use]
    pub fn point(mut self, label: impl Into<String>, value: f64) -> Self {
        self.points.push(ChartPointDto {
            label: label.into(),
            value,
            color: None,
        });
        self
    }

    /// Adds a point with a color of its own, for a breakdown such as orders by status.
    #[must_use]
    pub fn colored_point(mut self, label: impl Into<String>, value: f64, color: BadgeColor) -> Self {
        self.points.push(ChartPointDto {
            label: label.into(),
            value,
            color: Some(color),
        });
        self
    }

    /// Sets text shown before each value, such as `$`.
    #[must_use]
    pub fn prefix(mut self, prefix: impl Into<String>) -> Self {
        self.value_prefix = Some(prefix.into());
        self
    }

    /// Sets text shown after each value, such as `%`.
    #[must_use]
    pub fn suffix(mut self, suffix: impl Into<String>) -> Self {
        self.value_suffix = Some(suffix.into());
        self
    }

    /// Sets how many of the dashboard's four columns the chart spans.
    #[must_use]
    pub fn col_span(mut self, span: u8) -> Self {
        self.col_span = span.clamp(1, 4);
        self
    }

    /// Finishes the widget.
    #[must_use]
    pub fn build(self) -> DashboardWidgetDto {
        DashboardWidgetDto::Chart {
            id: self.id,
            title: self.title,
            subtitle: self.subtitle,
            style: self.style,
            points: self.points,
            value_prefix: self.value_prefix,
            value_suffix: self.value_suffix,
            col_span: self.col_span,
        }
    }
}

impl From<ChartWidget> for DashboardWidgetDto {
    fn from(widget: ChartWidget) -> Self {
        widget.build()
    }
}

/// Fluent builder for a compact dashboard table widget (e.g. "Recent Orders").
#[derive(Debug, Clone)]
pub struct TableWidget {
    id: String,
    title: String,
    subtitle: Option<String>,
    action_label: Option<String>,
    action_href: Option<String>,
    columns: Vec<TableWidgetColumnDto>,
    rows: Vec<TableWidgetRowDto>,
    col_span: u8,
}

impl TableWidget {
    /// A table with an `id` that is unique on the dashboard, and a title. It spans the dashboard's
    /// full width unless you set [`col_span`](Self::col_span).
    #[must_use]
    pub fn new(id: impl Into<String>, title: impl Into<String>) -> Self {
        Self {
            id: id.into(),
            title: title.into(),
            subtitle: None,
            action_label: None,
            action_href: None,
            columns: Vec::new(),
            rows: Vec::new(),
            col_span: 4,
        }
    }

    /// Adds a line under the table's title.
    #[must_use]
    pub fn subtitle(mut self, subtitle: impl Into<String>) -> Self {
        self.subtitle = Some(subtitle.into());
        self
    }

    /// Adds a link beside the title, such as `View all`, to a path inside the panel.
    #[must_use]
    pub fn action(mut self, label: impl Into<String>, href: impl Into<String>) -> Self {
        self.action_label = Some(label.into());
        self.action_href = Some(href.into());
        self
    }

    /// Adds a column. `key` names the cell of each row that the column shows.
    #[must_use]
    pub fn column(mut self, key: impl Into<String>, label: impl Into<String>, align: ColumnAlign) -> Self {
        self.columns.push(TableWidgetColumnDto {
            key: key.into(),
            label: label.into(),
            align,
            badge_colors: BTreeMap::new(),
        });
        self
    }

    /// Adds a column that shows its cells as badges, colored by their value.
    #[must_use]
    pub fn badge_column(
        mut self,
        key: impl Into<String>,
        label: impl Into<String>,
        colors: impl IntoIterator<Item = (String, BadgeColor)>,
    ) -> Self {
        self.columns.push(TableWidgetColumnDto {
            key: key.into(),
            label: label.into(),
            align: ColumnAlign::Left,
            badge_colors: colors.into_iter().collect(),
        });
        self
    }

    /// Adds a row: a key that is unique in the table, an optional path inside the panel to open
    /// when the row is clicked, and the row's cells by column key.
    #[must_use]
    pub fn row(
        mut self,
        key: impl Into<String>,
        href: Option<String>,
        cells: BTreeMap<String, serde_json::Value>,
    ) -> Self {
        self.rows.push(TableWidgetRowDto {
            key: key.into(),
            href,
            cells,
        });
        self
    }

    /// Sets how many of the dashboard's four columns the table spans.
    #[must_use]
    pub fn col_span(mut self, span: u8) -> Self {
        self.col_span = span.clamp(1, 4);
        self
    }

    /// Finishes the widget.
    #[must_use]
    pub fn build(self) -> DashboardWidgetDto {
        DashboardWidgetDto::Table {
            id: self.id,
            title: self.title,
            subtitle: self.subtitle,
            action_label: self.action_label,
            action_href: self.action_href,
            columns: self.columns,
            rows: self.rows,
            col_span: self.col_span,
        }
    }
}

impl From<TableWidget> for DashboardWidgetDto {
    fn from(widget: TableWidget) -> Self {
        widget.build()
    }
}
