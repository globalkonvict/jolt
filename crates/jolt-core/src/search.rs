//! Package search: names, versions and descriptions from the npm registry.
//!
//! Why it exists: the packages panel suggests packages as the user types, so
//! nobody has to know a name exactly (ADR 0030). It asks the registry's public
//! search endpoint, which needs no account or key, and only when the user types.
//! Talks to: `registry.npmjs.org` over HTTPS (the client from `managed`), and
//! the desktop app's `search_packages` command.

use serde::{Deserialize, Serialize};
use std::fmt;
use std::time::Duration;
use ts_rs::TS;

/// The registry's search endpoint.
pub const SEARCH_URL: &str = "https://registry.npmjs.org/-/v1/search";
/// Longer queries are not package names; they are answered with nothing, unsent.
const MAX_QUERY: usize = 200;
/// How many packages one search returns.
const RESULTS: &str = "10";
/// A suggestion that comes later than this is no longer useful.
const TIMEOUT: Duration = Duration::from_secs(8);

/// One package the registry found.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct PackageHit {
    /// The package name, such as `lodash`.
    pub name: String,
    /// Its latest version.
    pub version: String,
    /// What it says it does, if it says.
    pub description: Option<String>,
}

/// Why a search found nothing to show.
#[derive(Debug, PartialEq, Eq)]
pub enum SearchError {
    /// The registry could not be reached or answered with an error.
    Network(String),
    /// The registry answered with something that is not a search result.
    BadAnswer(String),
}

impl fmt::Display for SearchError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SearchError::Network(detail) => write!(
                f,
                "Could not search the npm registry ({detail}). Check your internet connection, or type the package name and install it."
            ),
            SearchError::BadAnswer(detail) => write!(
                f,
                "The npm registry sent an answer that could not be read ({detail}). Type the package name and install it."
            ),
        }
    }
}

impl std::error::Error for SearchError {}

/// The registry's answer, keeping only what is shown.
#[derive(Deserialize)]
struct Answer {
    objects: Vec<Found>,
}

#[derive(Deserialize)]
struct Found {
    package: Package,
}

#[derive(Deserialize)]
struct Package {
    name: String,
    version: String,
    description: Option<String>,
}

/// Searches the npm registry for `query`. An empty query, or one longer than a
/// package name could be, returns nothing without asking.
pub fn search(query: &str) -> Result<Vec<PackageHit>, SearchError> {
    let query = query.trim();
    if query.is_empty() || query.len() > MAX_QUERY {
        return Ok(Vec::new());
    }
    let text = crate::managed::agent()
        .get(SEARCH_URL)
        .query("text", query)
        .query("size", RESULTS)
        .config()
        .timeout_global(Some(TIMEOUT))
        .build()
        .call()
        .map_err(|e| SearchError::Network(e.to_string()))?
        .body_mut()
        .read_to_string()
        .map_err(|e| SearchError::Network(e.to_string()))?;
    parse(&text)
}

/// Reads the registry's JSON answer.
fn parse(text: &str) -> Result<Vec<PackageHit>, SearchError> {
    let answer: Answer =
        serde_json::from_str(text).map_err(|e| SearchError::BadAnswer(e.to_string()))?;
    Ok(answer
        .objects
        .into_iter()
        .map(|found| PackageHit {
            name: found.package.name,
            version: found.package.version,
            // An empty description says nothing, so it is shown as none.
            description: found.package.description.filter(|d| !d.trim().is_empty()),
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_names_versions_and_descriptions() {
        let text = r#"{"objects":[
            {"package":{"name":"lodash","version":"4.17.21","description":"Lodash modular utilities.","links":{}},"score":{}},
            {"package":{"name":"@scope/thing","version":"1.0.0"}},
            {"package":{"name":"blank","version":"0.1.0","description":"  "}}
        ],"total":3}"#;
        assert_eq!(
            parse(text).unwrap(),
            vec![
                PackageHit {
                    name: "lodash".into(),
                    version: "4.17.21".into(),
                    description: Some("Lodash modular utilities.".into()),
                },
                PackageHit {
                    name: "@scope/thing".into(),
                    version: "1.0.0".into(),
                    description: None,
                },
                PackageHit {
                    name: "blank".into(),
                    version: "0.1.0".into(),
                    description: None,
                },
            ]
        );
    }

    #[test]
    fn a_malformed_answer_is_an_error_that_says_what_to_do() {
        let error = parse("<html>busy</html>").unwrap_err();
        assert!(matches!(error, SearchError::BadAnswer(_)));
        assert!(error.to_string().contains("install it"));
        assert!(matches!(
            parse(r#"{"total":0}"#),
            Err(SearchError::BadAnswer(_))
        ));
    }

    #[test]
    fn empty_and_overlong_queries_ask_nothing() {
        // Neither reaches the network, so this passes offline.
        assert_eq!(search("   "), Ok(Vec::new()));
        assert_eq!(search(&"a".repeat(MAX_QUERY + 1)), Ok(Vec::new()));
    }
}
