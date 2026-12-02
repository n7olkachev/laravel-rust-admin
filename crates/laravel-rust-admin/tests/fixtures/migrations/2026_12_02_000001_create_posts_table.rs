use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("posts", |table| {
            table.id();
            table.string("title");
            table.string("slug");
            table.string("status");
            table.text("body").nullable();
            table.big_integer("views").default(0);
            table.boolean("featured").default(false);
            table.timestamps();
        })
        .await
}
