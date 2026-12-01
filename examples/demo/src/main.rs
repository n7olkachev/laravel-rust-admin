//! A small shop's back office, to see `laravel-rust-admin` at work.
//!
//! ```shell
//! cargo run -p laravel-rust-admin-demo
//! ```
//!
//! Then open <http://127.0.0.1:8000/admin>, or set `SERVER_PORT` to serve on another port. The
//! data lives in an in-memory SQLite database that is created and seeded on every start, so
//! there's nothing to set up and nothing to clean up.

mod dashboard;
mod models;
mod resources;
mod seed;

use std::process::ExitCode;

use laravel::Application;
use laravel::config::app::Environment;
use laravel::config::database::ConnectionConfig;
use laravel::crypt::Encrypter;
use laravel::http::Request;
use laravel_rust_admin::prelude::*;

use crate::models::{Customer, Product};
use crate::resources::OrderResource;

fn main() -> ExitCode {
    Application::configure()
        .with_config(|config, _| {
            // A real application sets these in `.env`. The demo sets them here so that it runs
            // straight from a checkout.
            config.app.name = "Acme".to_owned();
            config.app.env = Environment::Local;
            config.app.debug = true;
            if config.app.key.is_none() {
                config.app.key = Some(Encrypter::generate_key(config.app.cipher));
            }

            // One connection, because every connection to `sqlite::memory:` is its own database.
            let mut connection = ConnectionConfig::new("sqlite::memory:");
            connection.max_connections = 1;
            config.database.default = "demo".into();
            config.database.add_connection("demo", connection);
        })
        .with_providers(|providers| {
            providers.add(admin());
        })
        .with_routing(|routing, _| {
            routing.web(|route| {
                route.redirect("/", "/admin");
            });
        })
        .booted(|app| async move {
            seed::run().await?;

            let server = &app.config().server;
            println!("\n  Acme back office: http://{}:{}/admin\n", server.host, server.port);

            Ok::<_, laravel::Error>(())
        })
        .run()
}

/// Who is using the panel. A real panel reads the logged-in user here, such as with
/// `request.user::<User>().await?`.
async fn current_user(_request: &Request) -> laravel::Result<Option<AdminUser>> {
    Ok(Some(
        AdminUser::new("Olivia Martin").email("olivia@acme.test").role("Owner"),
    ))
}

/// The panel: three resources, a dashboard, and who is using it.
///
/// It has no `authorize` gate and no `middleware`, so it only opens because the demo runs in the
/// `local` environment. Anywhere else, such a panel answers `403` until you add one:
///
/// ```ignore
/// async fn admins_only(request: &Request) -> laravel::Result<bool> {
///     Ok(request.user::<User>().await?.is_some_and(|user| user.is_admin))
/// }
///
/// AdminPanel::new()
///     .middleware(laravel::auth::Authenticate)
///     .authorize(admins_only)
/// ```
fn admin() -> AdminPanel {
    let panel = AdminPanel::new()
        .path("/admin")
        .brand("Acme")
        .subtitle("Back office")
        .user_resolver(current_user)
        .resource::<OrderResource>()
        .resource::<Customer>()
        .resource::<Product>();

    dashboard::register(panel)
}
