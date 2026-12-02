//! Procedural macros for `laravel-rust-admin`.
//!
//! Depend on `laravel-rust-admin` instead, which re-exports `#[derive(AdminResource)]` and
//! documents the trait it implements.

use proc_macro::TokenStream;
use proc_macro2::TokenStream as TokenStream2;
use quote::quote;
use syn::parse::{Parse, ParseStream};
use syn::punctuated::Punctuated;
use syn::{
    Attribute, Data, DeriveInput, Fields, GenericArgument, LitBool, LitInt, LitStr, Path, PathArguments, Token, Type,
    bracketed, parenthesized, parse_macro_input,
};

/// Makes a `#[model]` struct an admin resource, with a table and a form built from its fields.
///
/// Put the derive under `#[model]`, and name the inputs the panel may create and update the
/// model with. Without them, the resource is read-only.
///
/// ```ignore
/// #[model]
/// #[derive(AdminResource)]
/// #[admin(icon = "document-text", group = "Content", create = StorePost, update = StorePost)]
/// pub struct Post {
///     pub id: i64,
///     #[admin(column(searchable, sortable))]
///     pub title: String,
///     #[admin(column(badge), filter(select = ["draft", "published"]), field(options = ["draft", "published"]))]
///     pub status: PostStatus,
///     pub body: Option<String>,
///     pub created_at: Timestamp,
///     pub updated_at: Timestamp,
/// }
/// ```
///
/// Register the model itself as the resource: `AdminPanel::new().resource::<Post>()`.
///
/// # What the derive works out by itself
///
/// Every field becomes a column of the table and a field of the form, except:
///
/// - Relationships, such as a `BelongsTo<User>` field.
/// - Fields that serde skips, and `PasswordHash` and `RememberToken` fields.
/// - In the form only: `id`, `created_at`, and `updated_at`.
///
/// A field's type decides how its column and its form field look:
///
/// | Type | Column | Form field |
/// | --- | --- | --- |
/// | `bool` | `boolean` | `toggle` |
/// | An integer | `number` | `number` |
/// | `f32`, `f64`, `Decimal` | `number` | `decimal` |
/// | `Timestamp`, `ZonedDateTime` | `datetime` | `datetime` |
/// | `civil::DateTime` | `datetime` | `civil_datetime` |
/// | `civil::Date` | `date` | `date` |
/// | `Json<T>`, `serde_json::Value` | `json` | `json` |
/// | Anything else | `text` | `text` |
///
/// A few names matter too. A field named `status`, `role`, or `plan` is a `badge` column. A text
/// field named `title`, `name`, `email`, `slug`, `number`, or `description` is searchable. In the
/// form, a name with `email` in it is an `email` field, one with `url` or `website` is a `url`
/// field, and `body`, `content`, `description`, `bio`, `notes`, and `summary` are text areas.
///
/// Columns that hold numbers, dates, and badges are sortable, and so are `id` and the searchable
/// columns. `updated_at` is hidden until the user turns it on. A field that isn't an `Option` is
/// marked as required in the form, except a switch.
///
/// # Options on the struct
///
/// | Option | Sets |
/// | --- | --- |
/// | `slug = "posts"` | The resource's name in URLs. By default, the struct's name in snake case and in the plural |
/// | `label = "Post"`, `plural = "Posts"` | What one record and several records are called |
/// | `icon = "document-text"` | The icon in the sidebar |
/// | `group = "Content"`, `sort = 2` | The sidebar group, and the resource's place in the sidebar |
/// | `title = "name"` | The column that names a record. By default, the first field named `title`, `name`, `email`, `slug`, or `number` |
/// | `default_sort = "-created_at"` | The order the table opens in. A leading `-` means descending |
/// | `create = StorePost`, `update = EditPost` | The `#[laravel::input(fills = ..)]` structs that the forms submit |
/// | `can_delete = false` | That the panel doesn't offer to delete records |
/// | `exportable = false` | That the table has no CSV export |
///
/// # Options on a field
///
/// `#[admin(skip)]` leaves a field out of both the table and the form. Otherwise, a field takes
/// any of `column(..)`, `field(..)`, and `filter(..)`.
///
/// `column(..)` adjusts the field's column:
///
/// | Option | Effect |
/// | --- | --- |
/// | `skip` | No column. With `searchable`, the field is still searched |
/// | `text`, `badge`, `boolean`, `number`, `datetime`, `date`, `relative_time`, `avatar`, `tags`, `json` | The kind of column |
/// | `currency = "USD"` | A column for an amount of money |
/// | `label = "SKU"` | The column's heading |
/// | `searchable`, `sortable` | Search in the column, or sort by it |
/// | `mono`, `copyable` | A monospace font, and a button that copies the value |
/// | `hidden` | Left out of the table until the user turns it on |
/// | `limit = 40` | Shorten longer text |
/// | `description = "email"` | Show another field's value under this one |
///
/// `field(..)` adjusts the field in the form:
///
/// | Option | Effect |
/// | --- | --- |
/// | `skip` | No form field |
/// | `text`, `email`, `url`, `password`, `textarea`, `number`, `decimal`, `select`, `radio`, `toggle`, `checkbox`, `date`, `datetime`, `civil_datetime`, `tags`, `json`, `readonly` | The kind of field |
/// | `options = ["draft", "published"]` | The choices of a `select` or `radio` field. A field with options is a `select` unless you say otherwise |
/// | `label = "SKU"`, `placeholder = ".."`, `helper = ".."` | The text around the field |
/// | `prefix = "$"`, `suffix = "kg"` | Text before or after the input |
/// | `required` | Mark the field as required |
/// | `default = true` | The value a new record starts with |
/// | `rows = 6`, `span_full` | A text area's height, and a field as wide as the form |
///
/// `filter(..)` adds a filter on the field above the table: `filter(boolean)`,
/// `filter(date_range)`, `filter(text)`, or `filter(select = ["draft", "published"])`. A `select`
/// filter compares the field as text, so it suits a field that holds text, such as an enum.
#[proc_macro_derive(AdminResource, attributes(admin))]
pub fn derive_admin_resource(input: TokenStream) -> TokenStream {
    let input = parse_macro_input!(input as DeriveInput);
    match expand_admin_resource(&input) {
        Ok(tokens) => tokens.into(),
        Err(err) => err.to_compile_error().into(),
    }
}

#[derive(Default)]
struct StructAdminArgs {
    slug: Option<String>,
    label: Option<String>,
    plural: Option<String>,
    icon: Option<String>,
    group: Option<String>,
    sort: Option<i32>,
    title: Option<String>,
    default_sort: Option<String>,
    create: Option<Path>,
    update: Option<Path>,
    can_delete: Option<bool>,
    exportable: Option<bool>,
}

#[derive(Default)]
struct FieldAdminArgs {
    skip_all: bool,
    column_skip: bool,
    column_kind: Option<String>,
    column_currency: Option<String>,
    column_label: Option<String>,
    column_searchable: Option<bool>,
    column_sortable: Option<bool>,
    column_mono: bool,
    column_copyable: bool,
    column_hidden: bool,
    column_limit: Option<usize>,
    column_description: Option<String>,

    field_skip: bool,
    field_kind: Option<String>,
    field_label: Option<String>,
    field_required: bool,
    field_placeholder: Option<String>,
    field_helper: Option<String>,
    field_prefix: Option<String>,
    field_suffix: Option<String>,
    field_rows: Option<u8>,
    field_default: Option<syn::Lit>,
    field_span_full: bool,
    field_options: Vec<String>,

    filter_kind: Option<FilterSpec>,
}

enum FilterSpec {
    Boolean,
    DateRange,
    Text,
    Select(Vec<String>),
}

fn parse_struct_args(attrs: &[Attribute]) -> syn::Result<StructAdminArgs> {
    let mut args = StructAdminArgs::default();
    for attr in attrs {
        if !attr.path().is_ident("admin") {
            continue;
        }
        attr.parse_nested_meta(|meta| {
            if meta.path.is_ident("slug") {
                args.slug = Some(meta.value()?.parse::<LitStr>()?.value());
            } else if meta.path.is_ident("label") {
                args.label = Some(meta.value()?.parse::<LitStr>()?.value());
            } else if meta.path.is_ident("plural") {
                args.plural = Some(meta.value()?.parse::<LitStr>()?.value());
            } else if meta.path.is_ident("icon") {
                args.icon = Some(meta.value()?.parse::<LitStr>()?.value());
            } else if meta.path.is_ident("group") {
                args.group = Some(meta.value()?.parse::<LitStr>()?.value());
            } else if meta.path.is_ident("sort") {
                args.sort = Some(meta.value()?.parse::<LitInt>()?.base10_parse()?);
            } else if meta.path.is_ident("title") {
                args.title = Some(meta.value()?.parse::<LitStr>()?.value());
            } else if meta.path.is_ident("default_sort") {
                args.default_sort = Some(meta.value()?.parse::<LitStr>()?.value());
            } else if meta.path.is_ident("create") {
                args.create = Some(meta.value()?.parse::<Path>()?);
            } else if meta.path.is_ident("update") {
                args.update = Some(meta.value()?.parse::<Path>()?);
            } else if meta.path.is_ident("can_delete") {
                args.can_delete = Some(meta.value()?.parse::<LitBool>()?.value());
            } else if meta.path.is_ident("exportable") {
                args.exportable = Some(meta.value()?.parse::<LitBool>()?.value());
            } else {
                return Err(meta.error("unsupported `#[admin(...)]` struct attribute"));
            }
            Ok(())
        })?;
    }
    Ok(args)
}

struct StrList(Vec<String>);

impl Parse for StrList {
    fn parse(input: ParseStream<'_>) -> syn::Result<Self> {
        let content;
        bracketed!(content in input);
        let items = Punctuated::<LitStr, Token![,]>::parse_terminated(&content)?;
        Ok(Self(items.into_iter().map(|s| s.value()).collect()))
    }
}

fn parse_field_args(attrs: &[Attribute]) -> syn::Result<FieldAdminArgs> {
    let mut args = FieldAdminArgs::default();
    for attr in attrs {
        if !attr.path().is_ident("admin") {
            continue;
        }
        attr.parse_nested_meta(|meta| {
            if meta.path.is_ident("skip") {
                args.skip_all = true;
                return Ok(());
            }
            if meta.path.is_ident("column") {
                let content;
                parenthesized!(content in meta.input);
                while !content.is_empty() {
                    let ident: syn::Ident = content.parse()?;
                    let name = ident.to_string();
                    match name.as_str() {
                        "skip" => args.column_skip = true,
                        "searchable" => args.column_searchable = Some(true),
                        "sortable" => args.column_sortable = Some(true),
                        "mono" => args.column_mono = true,
                        "copyable" => args.column_copyable = true,
                        "hidden" => args.column_hidden = true,
                        "text" | "badge" | "boolean" | "number" | "datetime" | "date" | "relative_time" | "avatar"
                        | "tags" | "json" => {
                            args.column_kind = Some(name);
                        }
                        "currency" => {
                            content.parse::<Token![=]>()?;
                            let code: LitStr = content.parse()?;
                            args.column_kind = Some("currency".to_owned());
                            args.column_currency = Some(code.value());
                        }
                        "label" => {
                            content.parse::<Token![=]>()?;
                            args.column_label = Some(content.parse::<LitStr>()?.value());
                        }
                        "limit" => {
                            content.parse::<Token![=]>()?;
                            args.column_limit = Some(content.parse::<LitInt>()?.base10_parse()?);
                        }
                        "description" => {
                            content.parse::<Token![=]>()?;
                            args.column_description = Some(content.parse::<LitStr>()?.value());
                        }
                        _ => {
                            return Err(syn::Error::new(
                                ident.span(),
                                format!("unsupported `column({name})` option"),
                            ));
                        }
                    }
                    if content.peek(Token![,]) {
                        content.parse::<Token![,]>()?;
                    }
                }
                return Ok(());
            }
            if meta.path.is_ident("field") {
                let content;
                parenthesized!(content in meta.input);
                while !content.is_empty() {
                    let ident: syn::Ident = content.parse()?;
                    let name = ident.to_string();
                    match name.as_str() {
                        "skip" => args.field_skip = true,
                        "required" => args.field_required = true,
                        "span_full" => args.field_span_full = true,
                        "text" | "email" | "url" | "password" | "textarea" | "number" | "decimal" | "select"
                        | "radio" | "toggle" | "checkbox" | "date" | "datetime" | "civil_datetime" | "tags"
                        | "json" | "readonly" => {
                            args.field_kind = Some(name);
                        }
                        "label" => {
                            content.parse::<Token![=]>()?;
                            args.field_label = Some(content.parse::<LitStr>()?.value());
                        }
                        "placeholder" => {
                            content.parse::<Token![=]>()?;
                            args.field_placeholder = Some(content.parse::<LitStr>()?.value());
                        }
                        "helper" => {
                            content.parse::<Token![=]>()?;
                            args.field_helper = Some(content.parse::<LitStr>()?.value());
                        }
                        "prefix" => {
                            content.parse::<Token![=]>()?;
                            args.field_prefix = Some(content.parse::<LitStr>()?.value());
                        }
                        "suffix" => {
                            content.parse::<Token![=]>()?;
                            args.field_suffix = Some(content.parse::<LitStr>()?.value());
                        }
                        "rows" => {
                            content.parse::<Token![=]>()?;
                            args.field_rows = Some(content.parse::<LitInt>()?.base10_parse()?);
                        }
                        "default" => {
                            content.parse::<Token![=]>()?;
                            args.field_default = Some(content.parse::<syn::Lit>()?);
                        }
                        "options" => {
                            content.parse::<Token![=]>()?;
                            let list: StrList = content.parse()?;
                            args.field_options = list.0;
                            if args.field_kind.is_none() {
                                args.field_kind = Some("select".to_owned());
                            }
                        }
                        _ => {
                            return Err(syn::Error::new(
                                ident.span(),
                                format!("unsupported `field({name})` option"),
                            ));
                        }
                    }
                    if content.peek(Token![,]) {
                        content.parse::<Token![,]>()?;
                    }
                }
                return Ok(());
            }
            if meta.path.is_ident("filter") {
                let content;
                parenthesized!(content in meta.input);
                let ident: syn::Ident = content.parse()?;
                match ident.to_string().as_str() {
                    "boolean" => args.filter_kind = Some(FilterSpec::Boolean),
                    "date_range" => args.filter_kind = Some(FilterSpec::DateRange),
                    "text" => args.filter_kind = Some(FilterSpec::Text),
                    "select" => {
                        content.parse::<Token![=]>()?;
                        let list: StrList = content.parse()?;
                        args.filter_kind = Some(FilterSpec::Select(list.0));
                    }
                    other => {
                        return Err(syn::Error::new(
                            ident.span(),
                            format!("unsupported `filter({other})` option"),
                        ));
                    }
                }
                return Ok(());
            }
            Err(meta.error("unsupported `#[admin(...)]` field attribute"))
        })?;
    }
    Ok(args)
}

fn expand_admin_resource(input: &DeriveInput) -> syn::Result<TokenStream2> {
    let struct_ident = &input.ident;
    let struct_name = struct_ident.to_string();
    let args = parse_struct_args(&input.attrs)?;

    let Data::Struct(data_struct) = &input.data else {
        return Err(syn::Error::new_spanned(
            input,
            "`#[derive(AdminResource)]` can only be used on structs with named fields",
        ));
    };
    let Fields::Named(named_fields) = &data_struct.fields else {
        return Err(syn::Error::new_spanned(
            input,
            "`#[derive(AdminResource)]` requires named fields",
        ));
    };

    let snake = to_snake_case(&struct_name);
    let slug = args.slug.unwrap_or_else(|| pluralize(&snake));
    let label = args.label.unwrap_or_else(|| humanize_pascal(&struct_name));
    let plural_label = args.plural.unwrap_or_else(|| pluralize(&label));
    let icon = args.icon.unwrap_or_else(|| "table-cells".to_owned());
    let nav_sort = args.sort.unwrap_or(0);
    let can_delete = args.can_delete.unwrap_or(true);
    let exportable = args.exportable.unwrap_or(true);

    let nav_group_tokens = match args.group {
        Some(group) => quote! { Some(#group) },
        None => quote! { None },
    };

    let create_ty = match args.create {
        Some(path) => quote! { #path },
        None => quote! { ::laravel_rust_admin::ReadOnly },
    };
    let update_ty = match args.update {
        Some(path) => quote! { #path },
        None => quote! { ::laravel_rust_admin::ReadOnly },
    };

    let mut column_tokens = Vec::new();
    let mut search_by = Vec::new();
    let mut filter_tokens = Vec::new();
    let mut field_tokens = Vec::new();
    let mut inferred_title: Option<String> = None;

    for field in &named_fields.named {
        let Some(field_ident) = &field.ident else {
            continue;
        };
        let field_name = field_ident.to_string();

        // Skip internal `#[model]` fields (`__connection`), serde-skipped secrets, and relations.
        if field_name.starts_with("__")
            || has_serde_skip(&field.attrs)
            || is_relation_type(&field.ty)
            || is_secret_type(&field.ty)
        {
            continue;
        }

        let fargs = parse_field_args(&field.attrs)?;
        if fargs.skip_all {
            continue;
        }

        if inferred_title.is_none() && matches!(field_name.as_str(), "title" | "name" | "email" | "slug" | "number") {
            inferred_title = Some(field_name.clone());
        }

        let (inner_ty_name, is_option) = unwrap_type_name(&field.ty);

        // --- Table column ---
        // `column(skip, searchable)` keeps a field out of the table but still searches it, such
        // as an email that another column shows as its description.
        if fargs.column_skip && fargs.column_searchable == Some(true) {
            search_by.push(field_name.clone());
        }
        if !fargs.column_skip {
            let inferred_kind = infer_column_kind(&field_name, &inner_ty_name);
            let kind = fargs.column_kind.as_deref().unwrap_or(inferred_kind);
            let mut expr = match kind {
                "badge" => quote! { ::laravel_rust_admin::Column::badge(#field_name) },
                "boolean" => quote! { ::laravel_rust_admin::Column::boolean(#field_name) },
                "number" => quote! { ::laravel_rust_admin::Column::number(#field_name) },
                "currency" => {
                    let code = fargs.column_currency.as_deref().unwrap_or("USD");
                    quote! { ::laravel_rust_admin::Column::currency(#field_name, #code) }
                }
                "datetime" => quote! { ::laravel_rust_admin::Column::datetime(#field_name) },
                "date" => quote! { ::laravel_rust_admin::Column::date(#field_name) },
                "relative_time" => quote! { ::laravel_rust_admin::Column::relative_time(#field_name) },
                "avatar" => quote! { ::laravel_rust_admin::Column::avatar(#field_name) },
                "tags" => quote! { ::laravel_rust_admin::Column::tags(#field_name) },
                "json" => quote! { ::laravel_rust_admin::Column::json(#field_name) },
                _ => quote! { ::laravel_rust_admin::Column::text(#field_name) },
            };

            if let Some(lbl) = &fargs.column_label {
                expr = quote! { #expr.label(#lbl) };
            }
            let default_searchable = inner_ty_name == "String"
                && matches!(
                    field_name.as_str(),
                    "title" | "name" | "email" | "slug" | "number" | "description"
                );
            if fargs.column_searchable.unwrap_or(default_searchable) {
                expr = quote! { #expr.searchable() };
            }
            let default_sortable = matches!(
                kind,
                "number" | "currency" | "datetime" | "date" | "relative_time" | "badge"
            ) || field_name == "id"
                || default_searchable;
            if fargs.column_sortable.unwrap_or(default_sortable) {
                expr = quote! { #expr.sortable() };
            }
            if fargs.column_mono || field_name == "id" || inner_ty_name == "Uuid" || inner_ty_name == "Ulid" {
                expr = quote! { #expr.mono() };
            }
            if fargs.column_copyable {
                expr = quote! { #expr.copyable() };
            }
            if fargs.column_hidden || field_name == "updated_at" {
                expr = quote! { #expr.hidden_by_default() };
            }
            if let Some(limit) = fargs.column_limit {
                expr = quote! { #expr.limit(#limit) };
            }
            if let Some(description) = &fargs.column_description {
                expr = quote! { #expr.description_column(#description) };
            }

            column_tokens.push(quote! { .column(#expr) });
        }

        // --- Table filter ---
        if let Some(filter_spec) = &fargs.filter_kind {
            let filter_expr = match filter_spec {
                FilterSpec::Boolean => quote! { ::laravel_rust_admin::Filter::boolean(#field_name) },
                FilterSpec::DateRange => quote! { ::laravel_rust_admin::Filter::date_range(#field_name) },
                FilterSpec::Text => quote! { ::laravel_rust_admin::Filter::text(#field_name) },
                FilterSpec::Select(opts) => {
                    quote! { ::laravel_rust_admin::Filter::select(#field_name).options([#(#opts),*]) }
                }
            };
            filter_tokens.push(quote! { .filter(#filter_expr) });
        }

        // --- Form field ---
        let auto_skip_form = matches!(field_name.as_str(), "id" | "created_at" | "updated_at");
        if !fargs.field_skip && !auto_skip_form {
            let inferred_fkind = infer_field_kind(&field_name, &inner_ty_name);
            let fkind = fargs.field_kind.as_deref().unwrap_or(inferred_fkind);
            let mut fexpr = match fkind {
                "email" => quote! { ::laravel_rust_admin::Field::email(#field_name) },
                "url" => quote! { ::laravel_rust_admin::Field::url(#field_name) },
                "password" => quote! { ::laravel_rust_admin::Field::password(#field_name) },
                "textarea" => quote! { ::laravel_rust_admin::Field::textarea(#field_name) },
                "number" => quote! { ::laravel_rust_admin::Field::number(#field_name) },
                "decimal" => quote! { ::laravel_rust_admin::Field::decimal(#field_name) },
                "select" => quote! { ::laravel_rust_admin::Field::select(#field_name) },
                "radio" => quote! { ::laravel_rust_admin::Field::radio(#field_name) },
                "toggle" => quote! { ::laravel_rust_admin::Field::toggle(#field_name) },
                "checkbox" => quote! { ::laravel_rust_admin::Field::checkbox(#field_name) },
                "date" => quote! { ::laravel_rust_admin::Field::date(#field_name) },
                "datetime" => quote! { ::laravel_rust_admin::Field::datetime(#field_name) },
                "civil_datetime" => {
                    quote! { ::laravel_rust_admin::Field::civil_datetime(#field_name) }
                }
                "tags" => quote! { ::laravel_rust_admin::Field::tags(#field_name) },
                "json" => quote! { ::laravel_rust_admin::Field::json(#field_name) },
                "readonly" => quote! { ::laravel_rust_admin::Field::readonly(#field_name) },
                _ => quote! { ::laravel_rust_admin::Field::text(#field_name) },
            };

            if let Some(lbl) = &fargs.field_label {
                fexpr = quote! { #fexpr.label(#lbl) };
            }
            if fargs.field_required || (!is_option && fkind != "toggle" && fkind != "checkbox") {
                fexpr = quote! { #fexpr.required() };
            }
            if is_option {
                fexpr = quote! { #fexpr.nullable() };
            }
            if let Some(ph) = &fargs.field_placeholder {
                fexpr = quote! { #fexpr.placeholder(#ph) };
            }
            if let Some(helper) = &fargs.field_helper {
                fexpr = quote! { #fexpr.helper(#helper) };
            }
            if let Some(prefix) = &fargs.field_prefix {
                fexpr = quote! { #fexpr.prefix(#prefix) };
            }
            if let Some(suffix) = &fargs.field_suffix {
                fexpr = quote! { #fexpr.suffix(#suffix) };
            }
            if let Some(rows) = fargs.field_rows {
                fexpr = quote! { #fexpr.rows(#rows) };
            }
            if let Some(default) = &fargs.field_default {
                fexpr = quote! { #fexpr.default_value(#default) };
            }
            if fargs.field_span_full || fkind == "textarea" || fkind == "json" {
                fexpr = quote! { #fexpr.column_span_full() };
            }
            if !fargs.field_options.is_empty() {
                let opts = &fargs.field_options;
                fexpr = quote! { #fexpr.options([#(#opts),*]) };
            }

            field_tokens.push(quote! { .field(#fexpr) });
        }
    }

    let search_count = search_by.len();
    let title_tokens = match args.title.or(inferred_title) {
        Some(col) => quote! { Some(#col) },
        None => quote! { None },
    };

    let default_sort_tokens = if let Some(raw_sort) = args.default_sort {
        if let Some(col) = raw_sort.strip_prefix('-') {
            quote! { .default_sort(#col, ::laravel_rust_admin::SortDirection::Desc) }
        } else {
            quote! { .default_sort(#raw_sort, ::laravel_rust_admin::SortDirection::Asc) }
        }
    } else {
        quote! {}
    };

    Ok(quote! {
        impl ::laravel_rust_admin::AdminResource for #struct_ident {
            type Model = Self;
            type CreateInput = #create_ty;
            type UpdateInput = #update_ty;

            fn slug() -> &'static str {
                #slug
            }

            fn label() -> &'static str {
                #label
            }

            fn plural_label() -> &'static str {
                #plural_label
            }

            fn icon() -> &'static str {
                #icon
            }

            fn navigation_group() -> Option<&'static str> {
                #nav_group_tokens
            }

            fn navigation_sort() -> i32 {
                #nav_sort
            }

            fn record_title_column() -> Option<&'static str> {
                #title_tokens
            }

            fn can_delete() -> bool {
                #can_delete
            }

            fn table(
                table: ::laravel_rust_admin::TableBuilder<Self::Model>,
            ) -> ::laravel_rust_admin::TableBuilder<Self::Model> {
                table
                    #(#column_tokens)*
                    .search_by([#(#search_by),*] as [&str; #search_count])
                    #(#filter_tokens)*
                    #default_sort_tokens
                    .exportable(#exportable)
            }

            fn form(
                form: ::laravel_rust_admin::FormBuilder,
            ) -> ::laravel_rust_admin::FormBuilder {
                form
                    #(#field_tokens)*
            }
        }
    })
}

fn has_serde_skip(attrs: &[Attribute]) -> bool {
    attrs.iter().any(|attr| {
        if !attr.path().is_ident("serde") {
            return false;
        }
        let mut skipped = false;
        let _ = attr.parse_nested_meta(|meta| {
            if meta.path.is_ident("skip") || meta.path.is_ident("skip_serializing") {
                skipped = true;
            }
            Ok(())
        });
        skipped
    })
}

fn is_relation_type(ty: &Type) -> bool {
    let (name, _) = unwrap_type_name(ty);
    matches!(
        name.as_str(),
        "BelongsTo"
            | "HasMany"
            | "HasOne"
            | "BelongsToMany"
            | "HasManyThrough"
            | "HasOneThrough"
            | "MorphOne"
            | "MorphMany"
            | "MorphTo"
            | "MorphToMany"
            | "MorphedByMany"
    )
}

fn is_secret_type(ty: &Type) -> bool {
    let (name, _) = unwrap_type_name(ty);
    matches!(name.as_str(), "PasswordHash" | "RememberToken")
}

fn unwrap_type_name(ty: &Type) -> (String, bool) {
    let Type::Path(type_path) = ty else {
        return (String::new(), false);
    };
    let Some(segment) = type_path.path.segments.last() else {
        return (String::new(), false);
    };
    let name = segment.ident.to_string();
    if name == "Option" {
        if let PathArguments::AngleBracketed(ab) = &segment.arguments
            && let Some(GenericArgument::Type(inner)) = ab.args.first()
        {
            let (inner_name, _) = unwrap_type_name(inner);
            return (inner_name, true);
        }
        return (name, true);
    }
    (name, false)
}

fn infer_column_kind(field_name: &str, ty_name: &str) -> &'static str {
    match ty_name {
        "bool" => "boolean",
        "i8" | "i16" | "i32" | "i64" | "u8" | "u16" | "u32" | "u64" | "usize" | "f32" | "f64" | "Decimal" => "number",
        "Timestamp" | "DateTime" | "ZonedDateTime" => "datetime",
        "Date" => "date",
        "Json" | "Value" => "json",
        _ if field_name == "status" || field_name == "role" || field_name == "plan" => "badge",
        _ => "text",
    }
}

fn infer_field_kind(field_name: &str, ty_name: &str) -> &'static str {
    match ty_name {
        "bool" => "toggle",
        "i8" | "i16" | "i32" | "i64" | "u8" | "u16" | "u32" | "u64" | "usize" => "number",
        "f32" | "f64" | "Decimal" => "decimal",
        "Timestamp" | "ZonedDateTime" => "datetime",
        "DateTime" => "civil_datetime",
        "Date" => "date",
        "Json" | "Value" => "json",
        _ if field_name.contains("email") => "email",
        _ if field_name.contains("url") || field_name.contains("website") => "url",
        _ if matches!(
            field_name,
            "body" | "content" | "description" | "bio" | "notes" | "summary"
        ) =>
        {
            "textarea"
        }
        _ => "text",
    }
}

fn to_snake_case(input: &str) -> String {
    let mut out = String::new();
    for (idx, ch) in input.chars().enumerate() {
        if ch.is_uppercase() {
            if idx > 0 {
                out.push('_');
            }
            for lower in ch.to_lowercase() {
                out.push(lower);
            }
        } else {
            out.push(ch);
        }
    }
    out
}

fn humanize_pascal(input: &str) -> String {
    let mut out = String::new();
    for (idx, ch) in input.chars().enumerate() {
        if ch.is_uppercase() && idx > 0 {
            out.push(' ');
        }
        out.push(ch);
    }
    out
}

fn pluralize(word: &str) -> String {
    if let Some(stem) = word.strip_suffix('y') {
        let prev_vowel = stem
            .chars()
            .last()
            .is_some_and(|c| matches!(c.to_ascii_lowercase(), 'a' | 'e' | 'i' | 'o' | 'u'));
        if !prev_vowel {
            return format!("{stem}ies");
        }
    }
    if word.ends_with('s') || word.ends_with("sh") || word.ends_with("ch") || word.ends_with('x') || word.ends_with('z')
    {
        format!("{word}es")
    } else {
        format!("{word}s")
    }
}
