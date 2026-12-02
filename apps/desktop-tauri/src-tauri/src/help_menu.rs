//! The Help menu: the product's own destinations (shortcuts, diagnostics) through the menu
//! bridge, and the web ones (docs, an issue, release notes, the site, the lab's tip page) opened
//! in the system browser by `url`.

use crate::{REPOSITORY_URL, SITE_URL};

/// The lab's tip page, Help ▸ Buy Us a Coffee: quiet, in a menu that is already there.
const SUPPORT_URL: &str = "https://buymeacoffee.com/localix";

/// Where a Help item that leads to the web goes; `None` for the rest.
pub(crate) fn url(id: &str) -> Option<String> {
    match id {
        "help_docs" => Some(format!("{REPOSITORY_URL}/tree/main/docs")),
        "help_report_issue" => Some(format!("{REPOSITORY_URL}/issues/new")),
        "help_releases" => Some(format!("{REPOSITORY_URL}/releases/latest")),
        "help_website" => Some(SITE_URL.to_string()),
        "help_support" => Some(SUPPORT_URL.to_string()),
        _ => None,
    }
}

pub(crate) fn build<R: tauri::Runtime>(
    handle: &tauri::AppHandle<R>,
    about: &tauri::menu::AboutMetadata,
) -> tauri::Result<tauri::menu::Submenu<R>> {
    use tauri::menu::{MenuItem, PredefinedMenuItem, Submenu};
    #[cfg(target_os = "macos")]
    let _ = about;
    // Product-specific Help menu. In-app destinations go through the menu bridge;
    // web destinations open in the system browser. About repeats here on
    // Windows/Linux (on macOS it already lives in the app menu).
    let help_shortcuts = MenuItem::with_id(
        handle,
        "help_shortcuts",
        "Keyboard Shortcuts",
        true,
        None::<&str>,
    )?;
    let help_diagnostics = MenuItem::with_id(
        handle,
        "help_diagnostics",
        "Diagnostics…",
        true,
        None::<&str>,
    )?;
    let help_docs = MenuItem::with_id(
        handle,
        "help_docs",
        "Localix Documentation",
        true,
        None::<&str>,
    )?;
    let help_report_issue = MenuItem::with_id(
        handle,
        "help_report_issue",
        "Report an Issue…",
        true,
        None::<&str>,
    )?;
    let help_releases =
        MenuItem::with_id(handle, "help_releases", "Release Notes", true, None::<&str>)?;
    let help_website = MenuItem::with_id(
        handle,
        "help_website",
        "Localix Website",
        true,
        None::<&str>,
    )?;
    // The lab's tip page, last among the web destinations.
    let help_support = MenuItem::with_id(
        handle,
        "help_support",
        "Buy Us a Coffee",
        true,
        None::<&str>,
    )?;
    #[cfg(not(target_os = "macos"))]
    let help_sep = PredefinedMenuItem::separator(handle)?;
    #[cfg(not(target_os = "macos"))]
    let help_about = PredefinedMenuItem::about(handle, None, Some(about.clone()))?;
    let help_menu = Submenu::with_items(
        handle,
        "Help",
        true,
        &[
            &help_shortcuts,
            &help_diagnostics,
            &PredefinedMenuItem::separator(handle)?,
            &help_docs,
            &help_report_issue,
            &help_releases,
            &help_website,
            &help_support,
            #[cfg(not(target_os = "macos"))]
            &help_sep,
            #[cfg(not(target_os = "macos"))]
            &help_about,
        ],
    )?;
    // Designate it as the macOS Help menu so AppKit adds the native Help search
    // field at the top (best-effort).
    #[cfg(target_os = "macos")]
    let _ = help_menu.set_as_help_menu_for_nsapp();
    Ok(help_menu)
}
