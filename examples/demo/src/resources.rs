//! The orders resource, written by hand to show what `AdminResource` offers beyond the derive:
//! a relationship in the table, tabs, filters, actions with their own fields, and policies.

use laravel::db::Builder;
use laravel::http::Request;
use laravel::model::update;
use laravel_rust_admin::prelude::*;

use crate::models::{EditOrder, Order, OrderStatus};

pub struct OrderResource;

const STATUSES: [(&str, &str); 5] = [
    ("pending", "Pending"),
    ("paid", "Paid"),
    ("shipped", "Shipped"),
    ("refunded", "Refunded"),
    ("cancelled", "Cancelled"),
];

impl AdminResource for OrderResource {
    type Model = Order;
    /// Orders come from the storefront, so the panel offers no "New order".
    type CreateInput = ReadOnly;
    type UpdateInput = EditOrder;

    fn slug() -> &'static str {
        "orders"
    }

    fn label() -> &'static str {
        "Order"
    }

    fn plural_label() -> &'static str {
        "Orders"
    }

    fn icon() -> &'static str {
        "shopping-bag"
    }

    fn navigation_group() -> Option<&'static str> {
        Some("Sales")
    }

    fn navigation_sort() -> i32 {
        1
    }

    fn record_title_column() -> Option<&'static str> {
        Some("number")
    }

    /// Loads each order's customer, so the table can show `customer.name`. A real panel would
    /// also narrow the query here to the orders this request's user may see.
    async fn query(_request: &Request, query: Builder<Order>) -> laravel::Result<Builder<Order>> {
        Ok(query.with(Order::customer))
    }

    fn table(table: TableBuilder<Order>) -> TableBuilder<Order> {
        table
            .column(Column::text("number").label("Order").searchable().sortable().copyable())
            .column(
                Column::avatar("customer.name")
                    .label("Customer")
                    .description_column("customer.email"),
            )
            .column(
                Column::badge("status")
                    .sortable()
                    .color("pending", BadgeColor::Amber)
                    .color("paid", BadgeColor::Sky)
                    .color("shipped", BadgeColor::Emerald)
                    .color("refunded", BadgeColor::Zinc)
                    .color("cancelled", BadgeColor::Rose),
            )
            .column(Column::number("items").sortable())
            .column(Column::currency("total", "USD").sortable())
            .column(Column::relative_time("placed_at").label("Placed").sortable())
            .column(Column::text("note").limit(40).hidden_by_default())
            .tab(TableTab::all("All orders"))
            .tab(
                TableTab::new("pending", "Pending", |query| {
                    query.filter(Order::status.eq(OrderStatus::Pending))
                })
                .color(BadgeColor::Amber),
            )
            .tab(
                TableTab::new("paid", "To ship", |query| {
                    query.filter(Order::status.eq(OrderStatus::Paid))
                })
                .color(BadgeColor::Sky),
            )
            .tab(
                TableTab::new("shipped", "Shipped", |query| {
                    query.filter(Order::status.eq(OrderStatus::Shipped))
                })
                .color(BadgeColor::Emerald),
            )
            .tab(TableTab::new("closed", "Not fulfilled", |query| {
                query.filter(Order::status.is_in([OrderStatus::Refunded, OrderStatus::Cancelled]))
            }))
            .filter(Filter::select("status").options(STATUSES))
            .filter(Filter::date_range("placed_at").label("Placed"))
            .default_sort("placed_at", SortDirection::Desc)
            .action(
                RowAction::new("ship", "Mark as shipped", |_context, mut order: Order| async move {
                    update!(order {
                        status: OrderStatus::Shipped
                    })
                    .await?;
                    Ok(ActionOutcome::message(format!("Order {} is on its way.", order.number)))
                })
                .icon("package")
                // Only a paid order can be shipped, so only a paid order offers this action.
                .available_when(|order: &Order| order.status == OrderStatus::Paid),
            )
            .action(
                RowAction::new("refund", "Refund", |context, mut order: Order| async move {
                    // What the user typed into the action's `reason` field.
                    let reason = context.string("reason").unwrap_or_default();
                    update!(order {
                        status: OrderStatus::Refunded,
                        note: Some(format!("Refunded: {reason}"))
                    })
                    .await?;
                    Ok(ActionOutcome::message(format!("Order {} was refunded.", order.number)))
                })
                .icon("receipt")
                .destructive()
                // There's nothing to give back until the customer has paid.
                .available_when(|order: &Order| matches!(order.status, OrderStatus::Paid | OrderStatus::Shipped))
                .confirmation(
                    ActionConfirmation::new(
                        "Refund this order?",
                        "The customer gets the full amount back. This can't be undone.",
                    )
                    .confirm_label("Refund"),
                )
                .field(
                    Field::textarea("reason")
                        .required()
                        .rows(3)
                        .placeholder("Why is this order being refunded?"),
                ),
            )
            .bulk_action(
                BulkAction::new("mark_paid", "Mark as paid", |_context, orders: Vec<Order>| async move {
                    let mut paid = 0;
                    for mut order in orders {
                        if order.status == OrderStatus::Pending {
                            update!(order {
                                status: OrderStatus::Paid
                            })
                            .await?;
                            paid += 1;
                        }
                    }
                    Ok(ActionOutcome::message(format!("Marked {paid} pending orders as paid.")).affected(paid))
                })
                .icon("credit-card"),
            )
    }

    fn form(form: FormBuilder) -> FormBuilder {
        form.section(
            FormSection::new("Fulfilment")
                .description("Where this order stands, and anything the team should know about it.")
                .columns(1)
                .field(Field::select("status").required().options(STATUSES))
                .field(Field::textarea("note").nullable().rows(4).max_length(500)),
        )
    }

    /// A shipped order is part of the books, so nobody deletes it from the panel. A real panel
    /// would ask a policy here, such as `request.can(OrderPolicy::delete, order).await`.
    async fn authorize_delete(_request: &Request, order: &Order) -> laravel::Result<bool> {
        Ok(order.status != OrderStatus::Shipped)
    }

    /// The sidebar counts the orders that are waiting for someone.
    async fn navigation_badge(_request: &Request) -> laravel::Result<Option<NavigationBadge>> {
        let waiting = Order::query()
            .filter(Order::status.eq(OrderStatus::Pending))
            .count()
            .await?;

        Ok((waiting > 0).then(|| NavigationBadge::new(waiting.to_string())))
    }
}
