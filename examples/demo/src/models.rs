//! The shop's models, and the input the admin panel may write to them.

use laravel::model::{BelongsTo, model};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel_rust_admin::AdminResource;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Plan {
    Free,
    Pro,
    Enterprise,
}

/// A customer. `#[derive(AdminResource)]` builds its table and form from the fields, and the
/// `#[admin(..)]` attributes adjust what the derive would pick by itself.
#[model]
#[derive(AdminResource)]
#[admin(
    icon = "users",
    group = "Sales",
    sort = 2,
    title = "name",
    default_sort = "-created_at",
    create = CustomerInput,
    update = CustomerInput
)]
pub struct Customer {
    #[admin(column(hidden))]
    pub id: i64,
    #[admin(column(avatar, searchable, sortable, description = "email"))]
    pub name: String,
    #[admin(column(skip, searchable), field(email))]
    pub email: String,
    #[admin(column(searchable))]
    pub company: Option<String>,
    #[admin(
        column(badge, sortable),
        filter(select = ["free", "pro", "enterprise"]),
        field(options = ["free", "pro", "enterprise"])
    )]
    pub plan: Plan,
    #[admin(column(sortable))]
    pub country: String,
    #[admin(
        filter(boolean),
        field(default = true, helper = "An inactive customer can't place orders.")
    )]
    pub active: bool,
    #[admin(column(relative_time, label = "Joined"))]
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

/// What the panel may set on a customer. The rules run for every create and update, so the
/// panel can never save a customer that the rest of the application would reject.
#[laravel::input(fills = Customer)]
#[validate(anyone)]
pub struct CustomerInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(190))]
    pub email: String,
    #[validate(max_length(120))]
    pub company: Option<String>,
    pub plan: Plan,
    #[validate(required, max_length(80))]
    pub country: String,
    pub active: bool,
}

#[model]
#[derive(AdminResource)]
#[admin(
    icon = "package",
    group = "Catalog",
    sort = 3,
    title = "name",
    default_sort = "name",
    create = ProductInput,
    update = ProductInput
)]
pub struct Product {
    #[admin(column(hidden))]
    pub id: i64,
    #[admin(column(searchable, sortable))]
    pub name: String,
    #[admin(column(label = "SKU", mono, copyable, searchable), field(label = "SKU"))]
    pub sku: String,
    #[admin(
        column(badge),
        filter(select = ["apparel", "accessories", "home", "stationery"]),
        field(options = ["apparel", "accessories", "home", "stationery"])
    )]
    pub category: String,
    #[admin(column(currency = "USD", sortable), field(prefix = "$"))]
    pub price: Decimal,
    #[admin(column(sortable), field(helper = "Units ready to ship."))]
    pub stock: i64,
    #[admin(
        filter(boolean),
        field(default = true, helper = "An inactive product is hidden from the storefront.")
    )]
    pub active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[laravel::input(fills = Product)]
#[validate(anyone)]
pub struct ProductInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[transform(uppercase)]
    #[validate(required, max_length(32))]
    pub sku: String,
    #[validate(required)]
    pub category: String,
    #[validate(required, min_value(0))]
    pub price: Decimal,
    #[validate(min_value(0))]
    pub stock: i64,
    pub active: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum OrderStatus {
    Pending,
    Paid,
    Shipped,
    Refunded,
    Cancelled,
}

#[model]
pub struct Order {
    pub id: i64,
    pub number: String,
    pub customer_id: i64,
    pub status: OrderStatus,
    pub items: i64,
    pub total: Decimal,
    pub note: Option<String>,
    pub placed_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub customer: BelongsTo<Customer>,
}

/// Orders come from the storefront, so the panel only changes what staff decide: where an
/// order stands, and a note about it.
#[laravel::input(fills = Order)]
#[validate(anyone)]
pub struct EditOrder {
    pub status: OrderStatus,
    #[validate(max_length(500))]
    pub note: Option<String>,
}
