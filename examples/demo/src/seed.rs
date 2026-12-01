//! Creates the demo's tables and fills them with a shop's worth of made-up data.

use laravel::db;
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::time::{Dates, ToSpan};

use crate::models::{Customer, Order, OrderStatus, Plan, Product};

/// A small deterministic generator, so every run of the demo shows the same shop.
struct Sequence(u64);

impl Sequence {
    fn next(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        self.0 >> 33
    }

    fn below(&mut self, limit: u64) -> u64 {
        self.next() % limit
    }

    fn pick<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        &items[self.below(items.len() as u64) as usize]
    }
}

fn dollars(cents: i64) -> Decimal {
    format!("{}.{:02}", cents / 100, cents % 100)
        .parse()
        .expect("an amount with two decimals is a decimal")
}

const FIRST_NAMES: [&str; 24] = [
    "Olivia", "Liam", "Emma", "Noah", "Ava", "Elijah", "Sophia", "Mateo", "Isabella", "Lucas", "Mia", "Kenji", "Amara",
    "Ethan", "Priya", "Jonas", "Chloe", "Diego", "Freya", "Omar", "Zoe", "Nikolai", "Leila", "Tomás",
];

const LAST_NAMES: [&str; 24] = [
    "Martin",
    "Chen",
    "Okafor",
    "Meyer",
    "Rossi",
    "Tanaka",
    "Novak",
    "Silva",
    "Dubois",
    "Haddad",
    "Larsen",
    "Kowalski",
    "Patel",
    "Nguyen",
    "Garcia",
    "Schmidt",
    "Andersson",
    "Ivanova",
    "O'Brien",
    "Castillo",
    "Yilmaz",
    "Fischer",
    "Moreau",
    "Sato",
];

const COMPANIES: [&str; 12] = [
    "Arcwell",
    "Evergreen Studio",
    "Northwind",
    "Paraframe",
    "Lumen & Co",
    "Halcyon Labs",
    "Brightside",
    "Kestrel Works",
    "Solstice",
    "Fathom",
    "Harbor Goods",
    "Tidewater",
];

const COUNTRIES: [&str; 10] = [
    "United States",
    "Germany",
    "United Kingdom",
    "France",
    "Japan",
    "Canada",
    "Brazil",
    "Netherlands",
    "Sweden",
    "Australia",
];

const PRODUCTS: [(&str, &str, &str, i64, i64); 14] = [
    ("Canvas Tote", "TOTE-001", "accessories", 2_400, 140),
    ("Merino Beanie", "BEAN-014", "apparel", 3_200, 85),
    ("Linen Apron", "APRN-003", "home", 4_800, 42),
    ("Stoneware Mug", "MUG-021", "home", 2_200, 260),
    ("Dot Grid Notebook", "NOTE-008", "stationery", 1_600, 310),
    ("Brass Pen", "PEN-002", "stationery", 5_400, 64),
    ("Wool Throw", "THRW-005", "home", 12_900, 18),
    ("Crewneck Sweater", "SWTR-011", "apparel", 9_800, 37),
    ("Leather Card Holder", "CARD-004", "accessories", 4_500, 96),
    ("Enamel Pin Set", "PINS-017", "accessories", 1_200, 0),
    ("Desk Calendar", "CAL-026", "stationery", 2_800, 150),
    ("Cotton Socks, 3 Pack", "SOCK-009", "apparel", 1_800, 220),
    ("Ceramic Planter", "PLNT-006", "home", 3_600, 7),
    ("Field Jacket", "JCKT-012", "apparel", 18_500, 12),
];

/// Creates the tables, then the customers, the products, and seven weeks of orders.
pub async fn run() -> laravel::Result<()> {
    db::transaction(async |tx| {
        tx.schema()
            .create("customers", |table| {
                table.id();
                table.string("name");
                table.string("email").unique();
                table.string("company").nullable();
                table.string("plan");
                table.string("country");
                table.boolean("active").default(true);
                table.timestamps();
            })
            .await?;

        tx.schema()
            .create("products", |table| {
                table.id();
                table.string("name");
                table.string("sku").unique();
                table.string("category");
                table.decimal("price", 10, 2);
                table.big_integer("stock").default(0);
                table.boolean("active").default(true);
                table.timestamps();
            })
            .await?;

        tx.schema()
            .create("orders", |table| {
                table.id();
                table.string("number").unique();
                table.foreign_id("customer_id");
                table.string("status");
                table.big_integer("items");
                table.decimal("total", 10, 2);
                table.text("note").nullable();
                table.timestamp("placed_at");
                table.timestamps();
            })
            .await?;

        Ok(())
    })
    .await?;

    let mut sequence = Sequence(2026);
    let now = laravel::now();

    let mut customers = Vec::new();
    for index in 0..48_usize {
        let first = FIRST_NAMES[index % FIRST_NAMES.len()];
        let last = LAST_NAMES[(index * 7 + index / FIRST_NAMES.len()) % LAST_NAMES.len()];
        let company = (sequence.below(4) != 0).then(|| (*sequence.pick(&COMPANIES)).to_owned());
        let domain = company.as_deref().map_or_else(
            || "example.com".to_owned(),
            |name| format!("{}.test", name.to_lowercase().replace([' ', '&'], "")),
        );
        let email = format!(
            "{}.{}@{domain}",
            first.to_lowercase().replace('á', "a"),
            last.to_lowercase().replace('\'', "")
        );
        let plan = match sequence.below(10) {
            0..=4 => Plan::Free,
            5..=8 => Plan::Pro,
            _ => Plan::Enterprise,
        };
        let joined = now
            .minus((sequence.below(400) as i64).days())
            .minus((sequence.below(24) as i64).hours());

        customers.push(
            create!(Customer {
                name: format!("{first} {last}"),
                email,
                company,
                plan,
                country: *sequence.pick(&COUNTRIES),
                active: sequence.below(9) != 0,
                created_at: joined.clone(),
                updated_at: joined,
            })
            .await?,
        );
    }

    for (name, sku, category, price, stock) in PRODUCTS {
        create!(Product {
            name,
            sku,
            category,
            price: dollars(price),
            stock,
            active: stock > 0,
        })
        .await?;
    }

    let mut number = 1_000;
    for day in (0..50_i64).rev() {
        // The shop is growing, so recent days are busier, and weekends are quieter.
        let base = 3 + (50 - day) / 9;
        let orders = base as u64 + sequence.below(4) - u64::from(day % 7 >= 5);

        // Minutes before this time of day, on that day. Sorted, so that order numbers rise with
        // the time the orders were placed.
        let mut minutes_ago: Vec<i64> = (0..orders).map(|_| sequence.below(24 * 60) as i64).collect();
        minutes_ago.sort_unstable_by(|a, b| b.cmp(a));

        for minutes in minutes_ago {
            number += 1;
            let placed = now.minus(day.days()).minus(minutes.minutes());

            // The older an order, the further along it is.
            let status = match (day, sequence.below(20)) {
                (_, 0) => OrderStatus::Cancelled,
                (_, 1) => OrderStatus::Refunded,
                (0..=1, 2..=11) => OrderStatus::Pending,
                (0..=4, 2..=13) => OrderStatus::Paid,
                (5.., 2) => OrderStatus::Pending,
                (5.., 3..=4) => OrderStatus::Paid,
                _ => OrderStatus::Shipped,
            };

            let items = 1 + sequence.below(4) as i64;
            let mut cents = 0;
            for _ in 0..items {
                cents += sequence.pick(&PRODUCTS).3;
            }

            create!(Order {
                number: format!("#{number}"),
                customer_id: sequence.pick(&customers).id,
                status,
                items,
                total: dollars(cents),
                note: None::<String>,
                placed_at: placed.clone(),
                created_at: placed.clone(),
                updated_at: placed,
            })
            .await?;
        }
    }

    Ok(())
}
