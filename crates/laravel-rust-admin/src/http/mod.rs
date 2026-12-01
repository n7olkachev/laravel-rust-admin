//! HTTP routing, middleware, and JSON/HTML handlers for the admin panel.

pub mod handlers;
mod middleware;
pub mod routes;

pub(crate) use middleware::{AuthorizePanel, LOCKED_MESSAGE, LockedPanel};
pub(crate) use routes::register_routes;
