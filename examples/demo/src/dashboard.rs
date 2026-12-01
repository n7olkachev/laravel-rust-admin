//! The dashboard: four numbers, two charts, and the latest orders.

use std::collections::BTreeMap;

use laravel::time::{Dates, ToSpan};
use laravel_rust_admin::prelude::*;
use laravel_rust_admin::protocol::DashboardWidgetDto;

use crate::models::{Customer, Order, OrderStatus};

const DAY: i64 = 86_400;

/// How many days the dashboard looks back, and compares with the same number of days before.
const WINDOW: i64 = 30;

pub fn register(panel: AdminPanel) -> AdminPanel {
    panel
        .widget_fn(revenue)
        .widget_fn(orders)
        .widget_fn(average_order)
        .widget_fn(customers)
        .widget_fn(orders_per_day)
        .widget_fn(orders_by_status)
        .widget_fn(latest_orders)
}

fn amount(order: &Order) -> f64 {
    order.total.to_string().parse().unwrap_or(0.0)
}

fn counts(order: &Order) -> bool {
    matches!(order.status, OrderStatus::Paid | OrderStatus::Shipped)
}

fn money(value: f64) -> String {
    let cents = (value * 100.0).round() as i64;
    let whole = (cents / 100).to_string();
    let mut grouped = String::new();
    for (index, digit) in whole.chars().enumerate() {
        if index > 0 && (whole.len() - index).is_multiple_of(3) {
            grouped.push(',');
        }
        grouped.push(digit);
    }
    format!("${grouped}.{:02}", cents % 100)
}

/// The change from `before` to `now`, such as `+12.4%`, and which way it points.
fn change(now: f64, before: f64) -> (String, TrendDirection) {
    if before == 0.0 {
        return ("New".to_owned(), TrendDirection::Neutral);
    }
    let percent = (now - before) / before * 100.0;
    let direction = if percent > 0.05 {
        TrendDirection::Up
    } else if percent < -0.05 {
        TrendDirection::Down
    } else {
        TrendDirection::Neutral
    };
    (format!("{percent:+.1}%"), direction)
}

/// The orders of the last `days` days, each with how many whole days ago it was placed.
async fn recent(days: i64) -> laravel::Result<Vec<(i64, Order)>> {
    let now = laravel::now().timestamp().as_second();
    let since = laravel::now().minus(days.days());

    let orders = Order::query()
        .filter(Order::placed_at.ge(since))
        .order_by(Order::placed_at.desc())
        .get()
        .await?;

    Ok(orders
        .into_iter()
        .map(|order| ((now - order.placed_at.as_second()) / DAY, order))
        .collect())
}

async fn revenue() -> laravel::Result<StatWidget> {
    let orders = recent(WINDOW * 2).await?;
    let total = |from: i64, to: i64| -> f64 {
        orders
            .iter()
            .filter(|(age, order)| (from..to).contains(age) && counts(order))
            .map(|(_, order)| amount(order))
            .sum()
    };

    let now = total(0, WINDOW);
    let (trend, direction) = change(now, total(WINDOW, WINDOW * 2));
    let daily: Vec<f64> = (0..WINDOW).rev().map(|day| total(day, day + 1)).collect();

    Ok(StatWidget::new("revenue", "Revenue", money(now))
        .description("vs. previous 30 days")
        .trend(trend, direction)
        .icon("credit-card")
        .color(BadgeColor::Emerald)
        .sparkline(daily))
}

async fn orders() -> laravel::Result<StatWidget> {
    let orders = recent(WINDOW * 2).await?;
    let count = |from: i64, to: i64| orders.iter().filter(|(age, _)| (from..to).contains(age)).count() as f64;

    let now = count(0, WINDOW);
    let (trend, direction) = change(now, count(WINDOW, WINDOW * 2));
    let daily: Vec<f64> = (0..WINDOW).rev().map(|day| count(day, day + 1)).collect();

    Ok(StatWidget::new("orders", "Orders", format!("{now}"))
        .description("vs. previous 30 days")
        .trend(trend, direction)
        .icon("shopping-bag")
        .color(BadgeColor::Sky)
        .sparkline(daily)
        .href("/resources/orders"))
}

async fn average_order() -> laravel::Result<StatWidget> {
    let orders = recent(WINDOW * 2).await?;
    let average = |from: i64, to: i64| -> f64 {
        let amounts: Vec<f64> = orders
            .iter()
            .filter(|(age, order)| (from..to).contains(age) && counts(order))
            .map(|(_, order)| amount(order))
            .collect();
        if amounts.is_empty() {
            0.0
        } else {
            amounts.iter().sum::<f64>() / amounts.len() as f64
        }
    };

    let now = average(0, WINDOW);
    let (trend, direction) = change(now, average(WINDOW, WINDOW * 2));

    Ok(StatWidget::new("average_order", "Average order", money(now))
        .description("vs. previous 30 days")
        .trend(trend, direction)
        .icon("receipt"))
}

async fn customers() -> laravel::Result<StatWidget> {
    let total = Customer::query().count().await?;
    let joined = Customer::query()
        .filter(Customer::created_at.ge(laravel::now().minus(WINDOW.days())))
        .count()
        .await?;

    Ok(StatWidget::new("customers", "Customers", total.to_string())
        .description(format!("{joined} joined in the last 30 days"))
        .icon("users")
        .href("/resources/customers"))
}

async fn orders_per_day() -> laravel::Result<ChartWidget> {
    const DAYS: i64 = 14;
    let orders = recent(DAYS).await?;

    let mut chart = ChartWidget::new("orders_per_day", "Orders per day", ChartStyle::Bar)
        .subtitle("The last 14 days")
        .col_span(2);
    for day in (0..DAYS).rev() {
        let label = laravel::now().minus(day.days()).strftime("%b %-d").to_string();
        let count = orders.iter().filter(|(age, _)| *age == day).count();
        chart = chart.point(label, count as f64);
    }

    Ok(chart)
}

async fn orders_by_status() -> laravel::Result<ChartWidget> {
    let orders = recent(WINDOW).await?;
    let mut by_status: BTreeMap<u8, usize> = BTreeMap::new();
    for (_, order) in &orders {
        *by_status.entry(order.status as u8).or_default() += 1;
    }
    let count = |status: OrderStatus| by_status.get(&(status as u8)).copied().unwrap_or(0) as f64;

    Ok(
        ChartWidget::new("orders_by_status", "Orders by status", ChartStyle::HorizontalBar)
            .subtitle("The last 30 days")
            .col_span(2)
            .colored_point("Shipped", count(OrderStatus::Shipped), BadgeColor::Emerald)
            .colored_point("Paid", count(OrderStatus::Paid), BadgeColor::Sky)
            .colored_point("Pending", count(OrderStatus::Pending), BadgeColor::Amber)
            .colored_point("Refunded", count(OrderStatus::Refunded), BadgeColor::Zinc)
            .colored_point("Cancelled", count(OrderStatus::Cancelled), BadgeColor::Rose),
    )
}

async fn latest_orders() -> laravel::Result<DashboardWidgetDto> {
    let orders = Order::query()
        .with(Order::customer)
        .order_by(Order::placed_at.desc())
        .limit(6)
        .get()
        .await?;

    let mut table = TableWidget::new("latest_orders", "Latest orders")
        .action("View all", "/resources/orders")
        .column("number", "Order", ColumnAlign::Left)
        .column("customer", "Customer", ColumnAlign::Left)
        .badge_column(
            "status",
            "Status",
            [
                ("pending".to_owned(), BadgeColor::Amber),
                ("paid".to_owned(), BadgeColor::Sky),
                ("shipped".to_owned(), BadgeColor::Emerald),
                ("refunded".to_owned(), BadgeColor::Zinc),
                ("cancelled".to_owned(), BadgeColor::Rose),
            ],
        )
        .column("total", "Total", ColumnAlign::Right);

    for order in &orders {
        let status = match order.status {
            OrderStatus::Pending => "pending",
            OrderStatus::Paid => "paid",
            OrderStatus::Shipped => "shipped",
            OrderStatus::Refunded => "refunded",
            OrderStatus::Cancelled => "cancelled",
        };
        let cells = BTreeMap::from([
            ("number".to_owned(), order.number.clone().into()),
            ("customer".to_owned(), order.customer.name.clone().into()),
            ("status".to_owned(), status.into()),
            ("total".to_owned(), money(amount(order)).into()),
        ]);
        table = table.row(
            order.id.to_string(),
            Some(format!("/resources/orders/{}", order.id)),
            cells,
        );
    }

    Ok(table.build())
}
