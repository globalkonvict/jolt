//! Product identity: display name, CLI name, bundle identifier and URLs.
//!
//! Why it exists: "Jolt" is a working name. Every user-visible name and URL is
//! read from `product.json` at the repository root, so a rename is a one-file
//! change (see docs/NAMING.md). Talks to: nothing; read by the CLI and the app.

use serde::Deserialize;
use std::sync::OnceLock;

/// The repository-root `product.json`, compiled into the binary so the app
/// never reads it from disk at run time.
const PRODUCT_JSON: &str = include_str!("../../../product.json");

/// User-visible identity of the product.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Product {
    /// Display name, for example "Jolt".
    pub name: String,
    /// Name of the command-line binary.
    pub cli_name: String,
    /// Reverse-DNS bundle identifier for the desktop app.
    pub identifier: String,
    /// One-sentence description used in help text and metadata.
    pub description: String,
    /// Website home page.
    pub website_url: String,
    /// Page where installers are published.
    pub releases_url: String,
    /// Source repository.
    pub repository_url: String,
}

/// Returns the product identity, parsed once from `product.json`.
///
/// The JSON is embedded at compile time and validated by this module's tests,
/// so a parse failure here means the build itself is broken.
pub fn product() -> &'static Product {
    static PRODUCT: OnceLock<Product> = OnceLock::new();
    PRODUCT.get_or_init(|| {
        serde_json::from_str(PRODUCT_JSON)
            .expect("product.json must match the Product struct; run `cargo test -p jolt-core`")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn product_json_parses_and_has_no_empty_fields() {
        let p = product();
        for (field, value) in [
            ("name", &p.name),
            ("cliName", &p.cli_name),
            ("identifier", &p.identifier),
            ("description", &p.description),
            ("websiteUrl", &p.website_url),
            ("releasesUrl", &p.releases_url),
            ("repositoryUrl", &p.repository_url),
        ] {
            assert!(
                !value.trim().is_empty(),
                "product.json field `{field}` is empty"
            );
        }
    }

    #[test]
    fn identifier_is_reverse_dns_and_urls_are_https() {
        let p = product();
        assert!(
            p.identifier.split('.').count() >= 3,
            "identifier must look like a.b.c"
        );
        // macOS rejects bundle identifiers ending in `.app`.
        assert!(!p.identifier.ends_with(".app"));
        for url in [&p.website_url, &p.releases_url, &p.repository_url] {
            assert!(url.starts_with("https://"), "{url} must use https");
        }
    }
}
