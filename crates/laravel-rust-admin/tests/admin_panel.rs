use laravel::foundation::ApplicationBuilder;
use laravel::model::{BelongsTo, create, model, update};
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use laravel_rust_admin::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum PostStatus {
    Draft,
    Published,
    Archived,
}

#[model]
pub struct Post {
    pub id: i64,
    pub title: String,
    pub slug: String,
    pub status: PostStatus,
    pub body: Option<String>,
    #[default]
    pub views: i64,
    #[default]
    pub featured: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[laravel::input(fills = Post)]
#[validate(anyone)]
pub struct PostInput {
    #[validate(required, min_length(3), max_length(120))]
    pub title: String,
    #[validate(required, max_length(120))]
    pub slug: String,
    pub status: PostStatus,
    pub body: Option<String>,
    pub views: i64,
    pub featured: bool,
}

pub struct PostResource;

impl AdminResource for PostResource {
    type Model = Post;
    type CreateInput = PostInput;
    type UpdateInput = PostInput;

    fn slug() -> &'static str {
        "posts"
    }

    fn label() -> &'static str {
        "Post"
    }

    fn plural_label() -> &'static str {
        "Posts"
    }

    fn icon() -> &'static str {
        "document-text"
    }

    fn navigation_group() -> Option<&'static str> {
        Some("Content")
    }

    fn record_title_column() -> Option<&'static str> {
        Some("title")
    }

    fn table(table: TableBuilder<Post>) -> TableBuilder<Post> {
        table
            .column(Column::number("id").label("ID").sortable().mono())
            .column(
                Column::text("title")
                    .label("Title")
                    .searchable()
                    .sortable()
                    .description_column("slug"),
            )
            .column(
                Column::badge("status")
                    .label("Status")
                    .sortable()
                    .color("published", BadgeColor::Emerald)
                    .color("draft", BadgeColor::Zinc)
                    .color("archived", BadgeColor::Amber),
            )
            .column(Column::number("views").label("Views").sortable())
            .column(Column::boolean("featured").label("Featured"))
            .column(Column::datetime("created_at").label("Created").sortable())
            .filter(Filter::select("status").label("Status").options([
                ("draft", "Draft"),
                ("published", "Published"),
                ("archived", "Archived"),
            ]))
            .filter(Filter::boolean("featured").label("Featured"))
            .filter(Filter::date_range("created_at").label("Created"))
            // A select filter compares its column as text, and `views` is a number, so this one
            // compares it itself.
            .filter(
                Filter::select("views")
                    .label("Views")
                    .options([("0", "None"), ("42", "Forty-two")])
                    .query(|query, value| match value.parse::<i64>() {
                        Ok(views) => query.filter(Post::views.eq(views)),
                        Err(_) => query,
                    }),
            )
            .tab(TableTab::all("All posts"))
            .tab(
                TableTab::new("published", "Published", |q| {
                    q.filter(Post::status.eq(PostStatus::Published))
                })
                .color(BadgeColor::Emerald),
            )
            .tab(
                TableTab::new("draft", "Drafts", |q| q.filter(Post::status.eq(PostStatus::Draft)))
                    .color(BadgeColor::Zinc),
            )
            .default_sort("id", SortDirection::Desc)
            .search_by(["body"])
            .action(
                RowAction::new("publish", "Publish", |_ctx, mut post: Post| async move {
                    update!(post {
                        status: PostStatus::Published
                    })
                    .await?;
                    Ok(ActionOutcome::message(format!("Published \"{}\".", post.title)))
                })
                .icon("check-circle")
                .confirm("Publish post?", "Make this post visible to readers.")
                // A post that is already published has nothing to publish.
                .available_when(|post: &Post| post.status != PostStatus::Published),
            )
            .action(RowAction::new("purge", "Purge", |_ctx, _post: Post| async move {
                panic!("the `purge` action must never run: `authorize_action` denies it");
            }))
            .bulk_action(
                BulkAction::new("archive", "Archive selected", |_ctx, posts: Vec<Post>| async move {
                    let count = posts.len() as u64;
                    for mut post in posts {
                        update!(post {
                            status: PostStatus::Archived
                        })
                        .await?;
                    }
                    Ok(ActionOutcome::message(format!("Archived {count} posts.")).affected(count))
                })
                .icon("archive-box"),
            )
            .bulk_action(BulkAction::new(
                "purge",
                "Purge selected",
                |_ctx, _posts: Vec<Post>| async move {
                    panic!("the `purge` action must never run: `authorize_action` denies it");
                },
            ))
    }

    fn form(form: FormBuilder) -> FormBuilder {
        form.section(
            FormSection::new("Post details")
                .description("Core metadata and publishing state.")
                .columns(2)
                .field(Field::text("title").label("Title").required())
                .field(Field::text("slug").label("Slug").required())
                .field(Field::select("status").label("Status").required().options([
                    ("draft", "Draft"),
                    ("published", "Published"),
                    ("archived", "Archived"),
                ]))
                .field(Field::number("views").label("Views").min(0.0))
                .field(Field::textarea("body").label("Body").rows(5).column_span_full())
                .field(Field::toggle("featured").label("Featured")),
        )
    }

    async fn authorize_action(_request: &Request, action: &str, _record: Option<&Post>) -> laravel::Result<bool> {
        Ok(action != "purge")
    }

    /// A featured post can't be deleted, so the tests have a record that a policy protects.
    async fn authorize_delete(_request: &Request, post: &Post) -> laravel::Result<bool> {
        Ok(!post.featured)
    }
}

#[laravel::input(fills = Category)]
#[validate(anyone)]
pub struct CategoryInput {
    #[validate(required, max_length(80))]
    pub name: String,
    #[validate(required, max_length(80))]
    pub slug: String,
    pub active: bool,
}

#[model]
#[derive(AdminResource)]
#[admin(
    icon = "tag",
    group = "Content",
    sort = 2,
    create = CategoryInput,
    update = CategoryInput,
)]
pub struct Category {
    pub id: i64,
    #[admin(column(searchable, sortable, description = "slug"), field(required))]
    pub name: String,
    #[admin(
        column(skip, searchable),
        field(required, prefix = "/", helper = "Lowercase, with dashes.")
    )]
    pub slug: String,
    #[admin(filter(boolean), field(default = true))]
    pub active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model]
pub struct Comment {
    pub id: i64,
    pub post_id: i64,
    pub body: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub post: BelongsTo<Post>,
}

/// A read-only resource whose table shows a column of a related model.
pub struct CommentResource;

impl AdminResource for CommentResource {
    type Model = Comment;
    type CreateInput = ReadOnly;
    type UpdateInput = ReadOnly;

    fn slug() -> &'static str {
        "comments"
    }

    fn label() -> &'static str {
        "Comment"
    }

    fn plural_label() -> &'static str {
        "Comments"
    }

    fn navigation_sort() -> i32 {
        5
    }

    async fn query(
        _request: &Request,
        query: laravel::db::Builder<Comment>,
    ) -> laravel::Result<laravel::db::Builder<Comment>> {
        Ok(query.with(Comment::post))
    }

    fn table(table: TableBuilder<Comment>) -> TableBuilder<Comment> {
        table
            .column(Column::text("body").searchable())
            .column(Column::text("post.title"))
            .default_sort("id", SortDirection::Asc)
    }
}

/// The posts a request may see: published ones, unless the request says it's an editor's. It
/// stands in for a resource that shows each user only their own team's records.
pub struct VisiblePostResource;

impl AdminResource for VisiblePostResource {
    type Model = Post;
    type CreateInput = ReadOnly;
    type UpdateInput = PostInput;

    fn slug() -> &'static str {
        "visible-posts"
    }

    fn label() -> &'static str {
        "Visible post"
    }

    fn plural_label() -> &'static str {
        "Visible posts"
    }

    fn navigation_sort() -> i32 {
        6
    }

    async fn query(
        request: &Request,
        query: laravel::db::Builder<Post>,
    ) -> laravel::Result<laravel::db::Builder<Post>> {
        Ok(match request.header("x-editor") {
            Some(_) => query,
            None => query.filter(Post::status.eq(PostStatus::Published)),
        })
    }

    fn table(table: TableBuilder<Post>) -> TableBuilder<Post> {
        table
            .column(Column::text("title").searchable())
            .default_sort("id", SortDirection::Asc)
            .action(RowAction::new("touch", "Touch", |_context, post: Post| async move {
                Ok(ActionOutcome::message(format!("Touched {}.", post.title)))
            }))
    }
}

/// A resource that asks the database to sort by a column of a related model.
pub struct SortsByRelation;

impl AdminResource for SortsByRelation {
    type Model = Comment;
    type CreateInput = ReadOnly;
    type UpdateInput = ReadOnly;

    fn slug() -> &'static str {
        "sorted-comments"
    }

    fn label() -> &'static str {
        "Comment"
    }

    fn plural_label() -> &'static str {
        "Comments"
    }

    fn table(table: TableBuilder<Comment>) -> TableBuilder<Comment> {
        table.column(Column::text("post.title").sortable())
    }
}

/// The database the tests run against: SQLite in memory, or the one `ADMIN_TEST_DATABASE_URL`
/// names, such as `postgres://postgres@127.0.0.1/admin_test`. Another database needs its
/// driver's feature too, as in `cargo test --features postgres`.
fn database() -> (String, String) {
    let url = std::env::var("ADMIN_TEST_DATABASE_URL").unwrap_or_else(|_| "sqlite::memory:".to_owned());
    let connection = match url.split(':').next() {
        Some("postgres" | "postgresql") => "postgres",
        Some("mysql") => "mysql",
        Some("mariadb") => "mariadb",
        _ => "sqlite",
    };

    (connection.to_owned(), url)
}

/// An application with the panel, for a test that reads no records. It has no tables.
fn configure_with_panel(panel: AdminPanel) -> ApplicationBuilder {
    let (connection, url) = database();

    Application::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([("DB_CONNECTION", connection), ("DATABASE_URL", url)])
        .with_providers(|providers| {
            providers.add(panel);
        })
}

laravel::db::migrations!(fn fixture_migrations = "tests/fixtures/migrations");

/// The same application with a database of the test's own. It holds the tables of
/// `tests/fixtures/migrations`, and what the test writes to it is rolled back.
fn configure_with_database(panel: AdminPanel) -> ApplicationBuilder {
    configure_with_panel(panel)
        .with_migrations(fixture_migrations())
        .refresh_database()
}

async fn current_user(_request: &Request) -> laravel::Result<Option<AdminUser>> {
    Ok(Some(AdminUser::new("Nikita").email("nikita@example.com").role("Admin")))
}

async fn nobody(_request: &Request) -> laravel::Result<bool> {
    Ok(false)
}

/// A widget that reads the request, to show that the panel hands it over.
async fn requested_path(request: &Request) -> laravel::Result<StatWidget> {
    Ok(StatWidget::new("path", "Path", request.path()))
}

fn create_app() -> Application {
    let panel = AdminPanel::new()
        .path("/admin")
        .brand("Acme Console")
        .subtitle("Test Workspace")
        .accent(AccentColor::Indigo)
        .user_resolver(current_user)
        .resource::<PostResource>()
        .resource::<Category>()
        .resource::<CommentResource>()
        .resource::<VisiblePostResource>()
        .widget_fn(|| async {
            let total = Post::query().count().await?;
            Ok(StatWidget::new("total_posts", "Total Posts", total.to_string())
                .description("All posts across statuses")
                .trend("+12%", TrendDirection::Up)
                .icon("document-text")
                .color(BadgeColor::Emerald))
        })
        .widget_for_request(requested_path);

    configure_with_database(panel).create()
}

#[laravel::test(app = create_app)]
async fn shell_assets_and_panel_schema_work(app: Application) {
    // Root SPA shell renders HTML with bootstrap JSON & CSRF meta tag
    let shell = app.get("/admin").await;
    shell.assert_ok();
    let html = shell.text();
    assert!(html.contains("Acme Console"));
    assert!(html.contains("laravel-admin-bootstrap"));
    assert!(html.contains("/vendor/laravel-rust-admin/app.js"));
    assert!(html.contains("/vendor/laravel-rust-admin/style.css"));

    // Deep client-side SPA routes also render the shell
    app.get("/admin/resources/posts/1/edit").await.assert_ok();

    // Unknown API paths return 404, not the HTML shell
    app.get("/admin/api/unknown-endpoint")
        .header("accept", "application/json")
        .await
        .assert_not_found();

    // Embedded vendor assets serve cleanly
    app.get("/vendor/laravel-rust-admin/app.js").await.assert_ok();
    app.get("/vendor/laravel-rust-admin/style.css").await.assert_ok();

    // Panel schema returns user + both manual and #[derive(AdminResource)] resources
    let panel = app.get("/admin/api/panel").header("accept", "application/json").await;
    panel.assert_ok();
    let body: serde_json::Value = panel.json();
    assert_eq!(body["brand"], "Acme Console");
    assert_eq!(body["user"]["name"], "Nikita");
    assert_eq!(body["resources"].as_array().unwrap().len(), 4);
    assert_eq!(body["resources"][0]["slug"], "posts");
    assert_eq!(body["resources"][1]["slug"], "categories");
    assert_eq!(body["resources"][1]["plural_label"], "Categories");
    assert_eq!(body["resources"][2]["slug"], "comments");
}

#[laravel::test(app = create_app)]
async fn the_derive_builds_a_resource_from_the_model_and_its_attributes(app: Application) {
    let panel: serde_json::Value = app
        .get("/admin/api/panel")
        .header("accept", "application/json")
        .await
        .json();
    let categories = &panel["resources"][1];

    assert_eq!(categories["icon"], "tag");
    assert_eq!(categories["navigation_group"], "Content");
    assert_eq!(categories["title_column"], "name");
    assert_eq!(categories["searchable"], true);

    // `slug` is searched but has no column of its own, because `name` shows it as a description.
    let columns: Vec<&str> = categories["columns"]
        .as_array()
        .unwrap()
        .iter()
        .map(|column| column["name"].as_str().unwrap())
        .collect();
    assert_eq!(columns, ["id", "name", "active", "created_at", "updated_at"]);
    assert_eq!(categories["columns"][1]["description_column"], "slug");
    assert_eq!(categories["columns"][1]["sortable"], true);
    assert_eq!(categories["columns"][4]["hidden_by_default"], true);

    assert_eq!(categories["filters"][0]["name"], "active");
    assert_eq!(categories["filters"][0]["control"]["kind"], "boolean");

    // The key and the timestamps aren't edited, so the form leaves them out.
    let fields = categories["form_sections"][0]["fields"].as_array().unwrap();
    let names: Vec<&str> = fields.iter().map(|field| field["name"].as_str().unwrap()).collect();
    assert_eq!(names, ["name", "slug", "active"]);
    assert_eq!(fields[1]["prefix"], "/");
    assert_eq!(fields[1]["helper"], "Lowercase, with dashes.");
    assert_eq!(fields[2]["kind"], "toggle");
    assert_eq!(fields[2]["default_value"], true);
}

#[laravel::test(app = create_app)]
async fn a_search_also_looks_in_the_search_by_columns(app: Application) {
    create!(Post {
        title: "Release notes",
        slug: "release-notes",
        status: PostStatus::Draft,
        body: Some("Streaming exports landed.".to_owned()),
    })
    .await
    .unwrap();
    create!(Category {
        name: "Guides",
        slug: "how-to",
        active: true
    })
    .await
    .unwrap();

    // `body` isn't a column of the posts table, and `slug` isn't a column of the categories table.
    let posts: serde_json::Value = app
        .get("/admin/api/resources/posts?search=streaming")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(posts["meta"]["total"], 1);

    let categories: serde_json::Value = app
        .get("/admin/api/resources/categories?search=how-to")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(categories["meta"]["total"], 1);

    let nothing: serde_json::Value = app
        .get("/admin/api/resources/posts?search=nowhere")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(nothing["meta"]["total"], 0);
}

#[laravel::test(app = create_app)]
async fn a_dotted_column_reads_a_loaded_relationship(app: Application) {
    let post = create!(Post {
        title: "Hello, world",
        slug: "hello-world",
        status: PostStatus::Published,
        body: None::<String>,
    })
    .await
    .unwrap();
    create!(Comment {
        post_id: post.id,
        body: "First!"
    })
    .await
    .unwrap();

    let panel: serde_json::Value = app
        .get("/admin/api/panel")
        .header("accept", "application/json")
        .await
        .json();
    let comments = &panel["resources"][2];
    assert_eq!(comments["columns"][1]["name"], "post.title");
    assert_eq!(comments["columns"][1]["label"], "Post title");
    // Both inputs are `ReadOnly`, so the panel offers neither a create nor an edit form.
    assert_eq!(comments["permissions"]["create"], false);
    assert_eq!(comments["permissions"]["edit"], false);

    let list: serde_json::Value = app
        .get("/admin/api/resources/comments")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(list["data"][0]["data"]["post"]["title"], "Hello, world");
    assert_eq!(list["data"][0]["can_edit"], false);

    let csv = app.get("/admin/api/resources/comments/export").await.text();
    assert_eq!(csv, "Body,Post title\nFirst!,\"Hello, world\"\n");

    app.post("/admin/api/resources/comments")
        .header("accept", "application/json")
        .json(json!({ "body": "Second" }))
        .await
        .assert_status(405);
}

#[test]
#[should_panic(expected = "the `post.title` column of the `sorted-comments` resource reads a relationship")]
fn a_dotted_column_cannot_be_sorted_by_the_database() {
    let _ = AdminPanel::new().resource::<SortsByRelation>();
}

#[test]
#[should_panic(expected = "two admin resources share the slug `posts`")]
fn two_resources_cannot_share_a_slug() {
    let _ = AdminPanel::new().resource::<PostResource>().resource::<PostResource>();
}

#[laravel::test(app = create_app)]
async fn a_cross_site_write_needs_the_token_the_shell_renders(app: Application) {
    let category = json!({ "name": "News", "slug": "news", "active": true });

    // A request from another site, without the session's token, is refused.
    app.post("/admin/api/resources/categories")
        .header("accept", "application/json")
        .header("sec-fetch-site", "cross-site")
        .json(&category)
        .await
        .assert_status(419);

    // The app sends the token from the shell's `<meta name="csrf-token">` tag.
    let shell = app.get("/admin").await;
    let html = shell.text();
    let token = html
        .split("name=\"csrf-token\" content=\"")
        .nth(1)
        .and_then(|rest| rest.split('"').next())
        .expect("the shell renders the CSRF token");
    assert!(!token.is_empty());

    app.post("/admin/api/resources/categories")
        .with_cookies_from(&shell)
        .header("accept", "application/json")
        .header("sec-fetch-site", "cross-site")
        .header("x-csrf-token", token)
        .json(&category)
        .await
        .assert_created();
}

#[laravel::test(app = create_app)]
async fn full_crud_validation_search_filters_tabs_actions_and_csv(app: Application) {
    // 1. Validation error (title too short) returns 422 JSON with field errors
    let invalid = app
        .post("/admin/api/resources/posts")
        .header("accept", "application/json")
        .json(json!({
            "title": "Hi",
            "slug": "hi",
            "status": "draft",
            "body": null,
            "views": 0,
            "featured": false
        }))
        .await;
    invalid.assert_unprocessable();
    let err_body: serde_json::Value = invalid.json();
    assert!(err_body["errors"]["title"].is_array());

    // 2. Valid create returns 201 Created
    let created = app
        .post("/admin/api/resources/posts")
        .header("accept", "application/json")
        .json(json!({
            "title": "Introducing Laravel Rust Admin",
            "slug": "introducing-laravel-rust-admin",
            "status": "draft",
            "body": "Built with Flux-inspired UI.",
            "views": 42,
            "featured": false
        }))
        .await;
    created.assert_created();
    let created_json: serde_json::Value = created.json();
    let id = created_json["record"]["key"].as_str().unwrap().to_owned();
    assert_eq!(created_json["record"]["title"], "Introducing Laravel Rust Admin");

    // Seed a second featured & published post directly via model create!
    let featured = create!(Post {
        title: "Rust ORM Deep Dive",
        slug: "rust-orm-deep-dive",
        status: PostStatus::Published,
        body: Some("Typed queries!".to_owned()),
        views: 950,
        featured: true,
    })
    .await
    .unwrap();

    // 3. List with tab counts, search, filter, sort
    let list = app
        .get("/admin/api/resources/posts?sort=views&dir=desc")
        .header("accept", "application/json")
        .await;
    list.assert_ok();
    let list_json: serde_json::Value = list.json();
    assert_eq!(list_json["meta"]["total"], 2);
    assert_eq!(list_json["tab_counts"]["all"], 2);
    assert_eq!(list_json["tab_counts"]["published"], 1);
    assert_eq!(list_json["tab_counts"]["draft"], 1);
    assert_eq!(list_json["data"][0]["title"], "Rust ORM Deep Dive");

    // Filter by tab=draft
    let drafts: serde_json::Value = app
        .get("/admin/api/resources/posts?tab=draft")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(drafts["meta"]["total"], 1);
    assert_eq!(drafts["data"][0]["key"], id);

    // Search query
    let searched: serde_json::Value = app
        .get("/admin/api/resources/posts?search=ORM")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(searched["meta"]["total"], 1);
    assert_eq!(searched["data"][0]["title"], "Rust ORM Deep Dive");

    // 4. Update record via PATCH
    let updated = app
        .patch(format!("/admin/api/resources/posts/records/{id}"))
        .header("accept", "application/json")
        .json(json!({
            "title": "Laravel Rust Admin v0.1",
            "slug": "laravel-rust-admin-v0-1",
            "status": "draft",
            "body": "Updated body.",
            "views": 100,
            "featured": false
        }))
        .await;
    updated.assert_ok();
    let updated_json: serde_json::Value = updated.json();
    assert_eq!(updated_json["record"]["data"]["title"], "Laravel Rust Admin v0.1");

    // 5. Custom row action ("publish")
    let action = app
        .post(format!("/admin/api/resources/posts/records/{id}/actions/publish"))
        .header("accept", "application/json")
        .json(json!({ "data": {} }))
        .await;
    action.assert_ok();
    let show: serde_json::Value = app
        .get(format!("/admin/api/resources/posts/records/{id}"))
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(show["record"]["data"]["status"], "published");

    // `authorize_action` refuses the `purge` action before its handler runs
    app.post(format!("/admin/api/resources/posts/records/{id}/actions/purge"))
        .header("accept", "application/json")
        .json(json!({ "data": {} }))
        .await
        .assert_forbidden();

    // 6. Custom bulk action ("archive")
    let bulk = app
        .post("/admin/api/resources/posts/bulk/archive")
        .header("accept", "application/json")
        .json(json!({ "ids": [id, featured.id.to_string()], "data": {} }))
        .await;
    bulk.assert_ok();
    let bulk_json: serde_json::Value = bulk.json();
    assert_eq!(bulk_json["affected"], 2);

    // 7. CSV Export
    let csv_resp = app.get("/admin/api/resources/posts/export").await;
    csv_resp.assert_ok();
    let csv = csv_resp.text();
    assert!(csv.starts_with("ID,Title,Status,Views,Featured,Created"));
    assert!(csv.contains("Laravel Rust Admin v0.1"));

    // 8. Global search across resources
    let gsearch: serde_json::Value = app
        .get("/admin/api/search?q=Admin")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(gsearch["groups"].as_array().unwrap().len(), 1);
    assert_eq!(gsearch["groups"][0]["resource_slug"], "posts");

    // 9. Dashboard widget returns live count
    let dash: serde_json::Value = app
        .get("/admin/api/dashboard")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(dash["widgets"][0]["value"], "2");
    assert_eq!(dash["widgets"][1]["value"], "/admin/api/dashboard");

    // 10. Per-record delete authorization blocks deleting featured post (403)
    app.delete(format!("/admin/api/resources/posts/records/{}", featured.id))
        .header("accept", "application/json")
        .await
        .assert_forbidden();

    // Non-featured post deletes cleanly
    app.delete(format!("/admin/api/resources/posts/records/{id}"))
        .header("accept", "application/json")
        .await
        .assert_ok();
    assert_eq!(Post::query().count().await.unwrap(), 1);

    // 11. Derived #[derive(AdminResource)] Category resource CRUD works out of the box!
    let cat = app
        .post("/admin/api/resources/categories")
        .header("accept", "application/json")
        .json(json!({ "name": "Tutorials", "slug": "tutorials", "active": true }))
        .await;
    cat.assert_created();
    let cats: serde_json::Value = app
        .get("/admin/api/resources/categories?filter[active]=true")
        .header("accept", "application/json")
        .await
        .json();
    assert_eq!(cats["meta"]["total"], 1);
}

#[laravel::test]
async fn panel_authorization_gate_blocks_unauthorized_users() {
    let panel = AdminPanel::new()
        .path("/admin")
        .authorize(nobody)
        .resource::<PostResource>();

    let app = configure_with_panel(panel).create();
    app.get("/admin/api/panel")
        .header("accept", "application/json")
        .await
        .assert_forbidden();
}

#[laravel::test(app = create_app)]
async fn the_shell_answers_with_or_without_a_trailing_slash(app: Application) {
    app.get("/admin").await.assert_ok();
    app.get("/admin/").await.assert_ok();
}

#[laravel::test(app = create_app)]
async fn an_export_streams_every_row_and_defuses_spreadsheet_formulas(app: Application) {
    // More rows than one export page holds, so the export has to stream several pages.
    let mut first_key = None;
    for number in 0..1_203 {
        let post = create!(Post {
            title: format!("Post {number}"),
            slug: format!("post-{number}"),
            status: PostStatus::Draft,
            body: None::<String>,
            views: number,
            featured: false,
        })
        .await
        .unwrap();
        first_key.get_or_insert(post.id);
    }
    create!(Post {
        title: "=HYPERLINK(\"https://evil.example\",\"Click\")",
        slug: "formula",
        status: PostStatus::Draft,
        body: None::<String>,
        views: -5,
        featured: false,
    })
    .await
    .unwrap();

    let response = app.get("/admin/api/resources/posts/export?sort=id&dir=asc").await;
    response.assert_ok();
    assert_eq!(response.header("content-type"), Some("text/csv; charset=utf-8"));
    assert_eq!(
        response.header("content-disposition"),
        Some("attachment; filename=\"posts.csv\"")
    );

    let csv = response.text();
    let lines: Vec<&str> = csv.lines().collect();
    assert_eq!(lines[0], "ID,Title,Status,Views,Featured,Created");
    assert_eq!(lines.len(), 1 + 1_204, "the export holds the header and every row");
    // Keys keep counting from one test to the next on PostgreSQL and MySQL, so the first isn't 1.
    let first_key = first_key.unwrap();
    assert!(lines[1].starts_with(&format!("{first_key},Post 0,draft,0,false,")));

    // The formula is quoted as text, and the negative number stays a number.
    let formula = lines.last().unwrap();
    assert!(
        formula.contains(r#""'=HYPERLINK(""https://evil.example"",""Click"")""#),
        "unexpected row: {formula}"
    );
    assert!(formula.contains(",draft,-5,false,"), "unexpected row: {formula}");
}

#[laravel::test]
async fn an_unprotected_panel_is_locked_outside_local_and_testing() {
    use laravel::config::app::Environment;

    let in_production = |panel: AdminPanel| {
        configure_with_panel(panel)
            .with_config(|config, _| {
                config.app.env = Environment::Production;
            })
            .create()
    };

    // Nothing decides who may use the panel, so production refuses everyone.
    let unprotected = in_production(AdminPanel::new().resource::<PostResource>());
    let response = unprotected
        .get("/admin/api/panel")
        .header("accept", "application/json")
        .await;
    response.assert_forbidden();
    assert!(response.text().contains("no access control configured"));
    unprotected.get("/admin").await.assert_forbidden();

    // A gate is a decision, so the panel opens.
    let gated = in_production(
        AdminPanel::new()
            .authorize(|_request: &Request| Box::pin(async { Ok(true) }))
            .resource::<PostResource>(),
    );
    gated
        .get("/admin/api/panel")
        .header("accept", "application/json")
        .await
        .assert_ok();
}

#[laravel::test(app = create_app)]
async fn a_record_outside_the_resources_query_does_not_exist_for_the_request(app: Application) {
    let post = |title: &'static str, status| {
        create!(Post {
            title,
            slug: title,
            status,
            body: None::<String>,
        })
    };
    let published = post("published", PostStatus::Published).await.unwrap();
    let draft = post("draft", PostStatus::Draft).await.unwrap();

    let base = "/admin/api/resources/visible-posts";
    let json_header = ("accept", "application/json");
    let edit = json!({
        "title": "Edited", "slug": "edited", "status": "draft", "body": null, "views": 0, "featured": false
    });

    // The table, the search, and the export only hold what the query lets through.
    let list: serde_json::Value = app.get(base).header(json_header.0, json_header.1).await.json();
    assert_eq!(list["meta"]["total"], 1);
    assert_eq!(list["data"][0]["title"], "published");

    let found: serde_json::Value = app
        .get("/admin/api/search?q=draft")
        .header(json_header.0, json_header.1)
        .await
        .json();
    let groups: Vec<&str> = found["groups"]
        .as_array()
        .unwrap()
        .iter()
        .map(|group| group["resource_slug"].as_str().unwrap())
        .collect();
    assert!(!groups.contains(&"visible-posts"), "the draft leaked into {groups:?}");

    assert_eq!(app.get(format!("{base}/export")).await.text(), "Title\npublished\n");

    // Every way to reach the draft by its key answers as if there were no such record.
    let record = format!("{base}/records/{}", draft.id);
    app.get(&record)
        .header(json_header.0, json_header.1)
        .await
        .assert_not_found();
    app.patch(&record)
        .header(json_header.0, json_header.1)
        .json(&edit)
        .await
        .assert_not_found();
    app.delete(&record)
        .header(json_header.0, json_header.1)
        .await
        .assert_not_found();
    app.post(format!("{record}/actions/touch"))
        .header(json_header.0, json_header.1)
        .json(json!({ "data": {} }))
        .await
        .assert_not_found();

    // A bulk delete that names both posts only deletes the one the request can see.
    let deleted: serde_json::Value = app
        .post(format!("{base}/bulk/delete"))
        .header(json_header.0, json_header.1)
        .json(json!({ "ids": [draft.id.to_string(), published.id.to_string()], "data": {} }))
        .await
        .json();
    assert_eq!(deleted["affected"], 1);
    assert!(Post::find(draft.id).await.unwrap().is_some(), "the draft survives");
    assert!(
        Post::find(published.id).await.unwrap().is_none(),
        "the published post is gone"
    );

    // The same URLs work for a request that the query lets see drafts.
    app.get(&record)
        .header(json_header.0, json_header.1)
        .header("x-editor", "1")
        .await
        .assert_ok();
    app.post(format!("{record}/actions/touch"))
        .header(json_header.0, json_header.1)
        .header("x-editor", "1")
        .json(json!({ "data": {} }))
        .await
        .assert_ok();
}

#[laravel::test(app = create_app)]
async fn an_action_with_a_malformed_body_is_refused(app: Application) {
    let post = create!(Post {
        title: "Hello",
        slug: "hello",
        status: PostStatus::Draft,
        body: None::<String>,
    })
    .await
    .unwrap();

    // `ids` must be a list of keys.
    let response = app
        .post("/admin/api/resources/posts/bulk/archive")
        .header("accept", "application/json")
        .json(json!({ "ids": "all", "data": {} }))
        .await;
    response.assert_unprocessable();

    // Nothing is selected.
    app.post("/admin/api/resources/posts/bulk/archive")
        .header("accept", "application/json")
        .json(json!({ "ids": [], "data": {} }))
        .await
        .assert_status(400);

    // There's no such action.
    app.post(format!("/admin/api/resources/posts/records/{}/actions/nope", post.id))
        .header("accept", "application/json")
        .json(json!({ "data": {} }))
        .await
        .assert_not_found();

    assert_eq!(Post::find(post.id).await.unwrap().unwrap().status, PostStatus::Draft);
}

#[laravel::test(app = create_app)]
async fn a_date_range_filter_keeps_the_records_between_two_dates(app: Application) {
    for (slug, day) in [
        ("early", "2026-01-10"),
        ("middle", "2026-01-15"),
        ("late", "2026-01-20"),
    ] {
        // Late in the day, so a filter that compared the instant with midnight would miss it.
        let created: Timestamp = format!("{day}T23:30:00Z").parse().unwrap();
        create!(Post {
            title: slug,
            slug,
            status: PostStatus::Draft,
            body: None::<String>,
            created_at: created,
            updated_at: created,
        })
        .await
        .unwrap();
    }

    let titles = async |range: &str| -> Vec<String> {
        let list: serde_json::Value = app
            .get(format!(
                "/admin/api/resources/posts?sort=id&dir=asc&filter[created_at]={range}"
            ))
            .header("accept", "application/json")
            .await
            .json();
        list["data"]
            .as_array()
            .unwrap()
            .iter()
            .map(|record| record["title"].as_str().unwrap().to_owned())
            .collect()
    };

    assert_eq!(titles("2026-01-12..2026-01-18").await, ["middle"]);
    // Both ends are part of the range.
    assert_eq!(titles("2026-01-10..2026-01-15").await, ["early", "middle"]);
    assert_eq!(titles("2026-01-15..").await, ["middle", "late"]);
    assert_eq!(titles("..2026-01-15").await, ["early", "middle"]);
    // A date that doesn't parse is no filter at all, not an error.
    assert_eq!(titles("yesterday..").await, ["early", "middle", "late"]);
    assert_eq!(titles("2026-13-45..2026-01-10").await, ["early"]);
}

/// The titles of the posts that a request for the posts table lists, oldest first.
async fn listed_posts(app: &Application, query: &str) -> Vec<String> {
    let list: serde_json::Value = app
        .get(format!("/admin/api/resources/posts?sort=id&dir=asc&{query}"))
        .header("accept", "application/json")
        .await
        .json();
    list["data"]
        .as_array()
        .unwrap()
        .iter()
        .map(|record| record["title"].as_str().unwrap().to_owned())
        .collect()
}

#[laravel::test(app = create_app)]
async fn a_search_takes_the_characters_of_a_like_pattern_as_they_are(app: Application) {
    for title in ["100% off", "snake_case", "back\\slash", "O'Brien", "Plain"] {
        create!(Post {
            title,
            slug: "post",
            status: PostStatus::Draft,
            body: None::<String>,
        })
        .await
        .unwrap();
    }

    // `%` and `_` match any text in a `like` pattern. In a search they only match themselves.
    assert_eq!(listed_posts(&app, "search=%25").await, ["100% off"]);
    assert_eq!(listed_posts(&app, "search=_").await, ["snake_case"]);
    assert_eq!(listed_posts(&app, "search=%5C").await, ["back\\slash"]);
    assert_eq!(listed_posts(&app, "search=%27").await, ["O'Brien"]);
    // A search ignores the case of ASCII letters on every database.
    assert_eq!(listed_posts(&app, "search=PLAIN").await, ["Plain"]);
}

#[laravel::test(app = create_app)]
async fn a_select_filter_with_a_query_of_its_own_compares_a_number(app: Application) {
    for (title, views) in [("quiet", 0), ("busy", 42)] {
        create!(Post {
            title,
            slug: title,
            status: PostStatus::Draft,
            body: None::<String>,
            views,
        })
        .await
        .unwrap();
    }

    assert_eq!(listed_posts(&app, "filter[views]=42").await, ["busy"]);
    assert_eq!(listed_posts(&app, "filter[views]=0").await, ["quiet"]);
    // The filter's query decides what a value that isn't a number means. This one ignores it.
    assert_eq!(listed_posts(&app, "filter[views]=many").await, ["quiet", "busy"]);
}

/// Gives the response a Content Security Policy nonce, as an application with a policy would.
#[laravel::http::middleware]
async fn use_a_nonce(request: Request, next: laravel::http::Next) -> laravel::http::Response {
    laravel::view::use_csp_nonce("nonce-for-this-response");
    next.run(request).await
}

#[laravel::test]
async fn the_shells_inline_script_carries_the_csp_nonce() {
    let app = configure_with_panel(AdminPanel::new().middleware(use_a_nonce)).create();
    let html = app.get("/admin").await.text();

    assert!(
        html.contains(r#"<script nonce="nonce-for-this-response">"#),
        "the inline script has no nonce: {html}"
    );
    // The bootstrap data is JSON, which a browser never runs, so it needs no nonce.
    assert!(html.contains(r#"<script id="laravel-admin-bootstrap" type="application/json">"#));

    // Without a policy, there's no nonce attribute at all.
    let plain = configure_with_panel(AdminPanel::new())
        .create()
        .get("/admin")
        .await
        .text();
    assert!(!plain.contains("nonce="));
}

#[laravel::test]
async fn the_shell_escapes_what_the_application_configures() {
    let panel = AdminPanel::new().brand(r#"</script><script>alert("x")</script> & Co"#);
    let html = configure_with_panel(panel).create().get("/admin").await.text();

    // The brand is in the title and in the bootstrap JSON, and closes neither of them.
    assert!(html.contains("<title>&lt;/script&gt;&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Co</title>"));
    assert!(html.contains(r#""brand":"\u003c/script>\u003cscript>alert(\"x\")\u003c/script> & Co""#));
    assert_eq!(
        html.matches("</script>").count(),
        3,
        "only the shell's own three scripts end"
    );
}

/// A user an application logs in, with the flag its admin panel is reserved for.
#[model]
#[derive(laravel::auth::Authenticatable)]
pub struct User {
    pub id: i64,
    pub name: String,
    pub email: String,
    #[default]
    pub is_admin: bool,
    #[serde(skip)]
    pub password: laravel::hash::PasswordHash,
    #[serde(skip)]
    pub remember_token: Option<laravel::auth::RememberToken>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

async fn admins_only(request: &Request) -> laravel::Result<bool> {
    Ok(request.user::<User>().await?.is_some_and(|user| user.is_admin))
}

async fn logged_in_user(request: &Request) -> laravel::Result<Option<AdminUser>> {
    let user = request.user::<User>().await?;
    Ok(user.map(|user| AdminUser::new(user.name).email(user.email)))
}

/// An input that only a logged-in user may submit, as an admin panel's inputs usually are.
#[laravel::input(fills = Category)]
#[validate(authenticated)]
pub struct StoreCategory {
    #[validate(required, max_length(80))]
    pub name: String,
    #[validate(required, max_length(80))]
    pub slug: String,
    pub active: bool,
}

pub struct GuardedCategories;

impl AdminResource for GuardedCategories {
    type Model = Category;
    type CreateInput = StoreCategory;
    type UpdateInput = StoreCategory;

    fn slug() -> &'static str {
        "guarded-categories"
    }

    fn label() -> &'static str {
        "Category"
    }

    fn plural_label() -> &'static str {
        "Categories"
    }

    fn table(table: TableBuilder<Category>) -> TableBuilder<Category> {
        table.column(Column::text("name"))
    }
}

/// An application whose panel is set up the way the README recommends: `Authenticate` decides
/// who is logged in, and a gate decides which of them may use the panel.
fn create_app_with_login() -> Application {
    let panel = AdminPanel::new()
        .middleware(laravel::auth::Authenticate)
        .authorize(admins_only)
        .user_resolver(logged_in_user)
        .resource::<PostResource>()
        .resource::<GuardedCategories>();

    configure_with_database(panel)
        .with_auth(|auth, _| {
            auth.session::<laravel::model::Users<User>>();
        })
        .create()
}

#[laravel::test(app = create_app_with_login)]
async fn the_gate_reads_the_user_that_authenticate_logged_in(app: Application) {
    let admin = create!(User {
        name: "Ada",
        email: "ada@example.com",
        is_admin: true,
        password: "a-long-password",
    })
    .await
    .unwrap();
    let member = create!(User {
        name: "Bob",
        email: "bob@example.com",
        password: "a-long-password",
    })
    .await
    .unwrap();

    let panel = || app.get("/admin/api/panel").header("accept", "application/json");

    // A guest never reaches the gate: `Authenticate` turns them away first.
    panel().await.assert_status(401);

    // A logged-in user who isn't an admin reaches the gate, and it refuses them.
    panel().acting_as(&member).await.assert_forbidden();
    app.get("/admin").acting_as(&member).await.assert_forbidden();

    // An admin gets the panel, which knows who they are.
    let response = panel().acting_as(&admin).await;
    response.assert_ok();
    let schema: serde_json::Value = response.json();
    assert_eq!(schema["user"]["name"], "Ada");
    assert_eq!(schema["user"]["email"], "ada@example.com");
    app.get("/admin").acting_as(&admin).await.assert_ok();

    // An input marked `#[validate(authenticated)]` accepts the admin's request.
    app.post("/admin/api/resources/guarded-categories")
        .header("accept", "application/json")
        .acting_as(&admin)
        .json(json!({ "name": "News", "slug": "news", "active": true }))
        .await
        .assert_created();
    assert_eq!(Category::query().count().await.unwrap(), 1);
}

#[laravel::test(app = create_app)]
async fn a_record_only_offers_the_actions_that_apply_to_it_and_that_the_user_may_run(app: Application) {
    let draft = create!(Post {
        title: "Draft",
        slug: "draft",
        status: PostStatus::Draft,
        body: None::<String>,
    })
    .await
    .unwrap();
    let record = format!("/admin/api/resources/posts/records/{}", draft.id);
    let actions = async || -> serde_json::Value {
        let shown: serde_json::Value = app.get(&record).header("accept", "application/json").await.json();
        shown["record"]["actions"].clone()
    };

    // `publish` applies to a draft. `purge` applies to every post, but `authorize_action` denies
    // it, so the panel never offers it.
    assert_eq!(actions().await, json!(["publish"]));

    app.post(format!("{record}/actions/publish"))
        .header("accept", "application/json")
        .json(json!({ "data": {} }))
        .await
        .assert_ok();

    // Once published, the post has nothing left to offer, and running the action by hand fails
    // with a message for the user.
    assert_eq!(actions().await, json!([]));
    let again = app
        .post(format!("{record}/actions/publish"))
        .header("accept", "application/json")
        .json(json!({ "data": {} }))
        .await;
    again.assert_unprocessable();
    assert!(again.text().contains("“Publish” isn't available for this post."));

    // The same goes for bulk actions: the one the user may not run isn't in the schema.
    let panel: serde_json::Value = app
        .get("/admin/api/panel")
        .header("accept", "application/json")
        .await
        .json();
    let bulk: Vec<&str> = panel["resources"][0]["bulk_actions"]
        .as_array()
        .unwrap()
        .iter()
        .map(|action| action["name"].as_str().unwrap())
        .collect();
    assert_eq!(bulk, ["archive"]);
    app.post("/admin/api/resources/posts/bulk/purge")
        .header("accept", "application/json")
        .json(json!({ "ids": [draft.id.to_string()], "data": {} }))
        .await
        .assert_forbidden();
}

#[laravel::test(app = create_app)]
async fn a_field_the_input_does_not_declare_is_never_written(app: Application) {
    // `CategoryInput` declares `name`, `slug`, and `active`. The key and the timestamps belong to
    // the model, so a request that names them changes neither. The key is the one the database
    // gave the record, which isn't always 1: on PostgreSQL and MySQL, keys keep counting from one
    // test to the next.
    let created = app
        .post("/admin/api/resources/categories")
        .header("accept", "application/json")
        .json(json!({
            "name": "News",
            "slug": "news",
            "active": true,
            "id": 999_999,
            "created_at": "2001-01-01T00:00:00Z",
        }))
        .await;
    created.assert_created();
    let created: serde_json::Value = created.json();
    let key = created["record"]["key"].as_str().unwrap().to_owned();
    let created_at = created["record"]["data"]["created_at"].as_str().unwrap().to_owned();
    assert_ne!(key, "999999", "the key was written");
    assert!(!created_at.starts_with("2001"), "created_at was written: {created_at}");

    let updated = app
        .patch(format!("/admin/api/resources/categories/records/{key}"))
        .header("accept", "application/json")
        .json(json!({
            "name": "Stories",
            "slug": "stories",
            "active": false,
            "id": 999_999,
            "created_at": "2001-01-01T00:00:00Z",
        }))
        .await;
    updated.assert_ok();
    let updated: serde_json::Value = updated.json();
    assert_eq!(updated["record"]["data"]["name"], "Stories");
    assert_eq!(updated["record"]["key"], key.as_str());
    assert_eq!(updated["record"]["data"]["created_at"], created_at.as_str());

    let categories = Category::query().get().await.unwrap();
    assert_eq!(categories.len(), 1);
    assert_eq!(categories[0].id.to_string(), key);
}
