//! Fluent builders for admin tables, forms, filters, tabs, and actions.

pub mod action;
pub mod form;
pub mod table;

pub use action::{ActionConfirmation, ActionContext, ActionOutcome, BulkAction, RowAction};
pub use form::{Field, FormBuilder, FormSection, SelectOption};
pub use table::{Column, Filter, TableBuilder, TableTab};

/// Convert a `snake_case` or `kebab-case` identifier into a human-friendly title label. A dotted
/// path into a relationship, such as `customer.name`, reads as `Customer name`.
pub(crate) fn humanize(input: &str) -> String {
    let words: Vec<String> = input
        .split(['_', '-', '.'])
        .filter(|part| !part.is_empty())
        .enumerate()
        .map(|(index, part)| {
            if part.eq_ignore_ascii_case("id") {
                return "ID".to_owned();
            }
            if part.eq_ignore_ascii_case("url") {
                return "URL".to_owned();
            }
            if part.eq_ignore_ascii_case("ip") {
                return "IP".to_owned();
            }
            if index == 0 {
                let mut chars = part.chars();
                match chars.next() {
                    Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                    None => String::new(),
                }
            } else {
                part.to_owned()
            }
        })
        .collect();
    if words.is_empty() {
        input.to_owned()
    } else {
        words.join(" ")
    }
}
