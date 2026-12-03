//! Pictures of a native browser page or of a region of the main view: what a capture is for,
//! how WebKit is asked for it, and how the result is encoded.

use serde::Serialize;
use std::time::Duration;
use tauri::Webview;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BrowserImage {
    data: String,
    media_type: &'static str,
    width: u32,
    height: u32,
}

/// The picture that stands in for the live page while app HTML covers its rectangle. It has to
/// arrive before the overlay's entrance animation ends, so it takes the frame already on screen
/// instead of waiting for the next paint, and ships as JPEG instead of a PNG that is several times
/// larger to encode and to carry over IPC.
#[cfg(target_os = "macos")]
pub(super) async fn capture(view: Webview, timeout: Duration) -> Result<BrowserImage, String> {
    use base64::Engine;
    use objc2::{runtime::AnyObject, AnyThread, MainThreadMarker};
    use objc2_app_kit::{
        NSBitmapImageFileType, NSBitmapImageRep, NSImage, NSImageCompressionFactor,
    };
    use objc2_foundation::{NSDictionary, NSError, NSNumber, NSString};
    use objc2_web_kit::{WKSnapshotConfiguration, WKWebView};
    use std::sync::mpsc;

    let (tx, rx) = mpsc::channel::<Result<BrowserImage, String>>();
    view.with_webview(move |platform| {
        let webview: &WKWebView = unsafe { &*platform.inner().cast() };
        let configuration = MainThreadMarker::new().map(|mtm| {
            let configuration = unsafe { WKSnapshotConfiguration::new(mtm) };
            unsafe { configuration.setAfterScreenUpdates(false) };
            configuration
        });
        let callback = block2::RcBlock::new(move |image: *mut NSImage, error: *mut NSError| {
            let result = if !error.is_null() {
                Err(unsafe { (&*error).localizedDescription().to_string() })
            } else if image.is_null() {
                Err("WebKit returned no browser image".to_string())
            } else {
                let image = unsafe { &*image };
                let size = image.size();
                let (file_type, media_type) = (NSBitmapImageFileType::JPEG, "image/jpeg");
                image
                    .TIFFRepresentation()
                    .ok_or_else(|| "WebKit image has no bitmap representation".to_string())
                    .and_then(|tiff| {
                        NSBitmapImageRep::initWithData(NSBitmapImageRep::alloc(), &tiff)
                            .ok_or_else(|| "Could not decode WebKit image".to_string())
                    })
                    .and_then(|bitmap| {
                        let quality = NSNumber::new_f64(0.75);
                        let properties = NSDictionary::<NSString, AnyObject>::from_slices(
                            &[unsafe { NSImageCompressionFactor }],
                            &[AsRef::<AnyObject>::as_ref(&*quality)],
                        );
                        unsafe { bitmap.representationUsingType_properties(file_type, &properties) }
                            .ok_or_else(|| format!("Could not encode WebKit image as {media_type}"))
                    })
                    .map(|encoded| BrowserImage {
                        data: base64::engine::general_purpose::STANDARD.encode(encoded.to_vec()),
                        media_type,
                        width: size.width.round() as u32,
                        height: size.height.round() as u32,
                    })
            };
            let _ = tx.send(result);
        });
        unsafe {
            webview.takeSnapshotWithConfiguration_completionHandler(
                configuration.as_deref(),
                &callback,
            )
        };
    })
    .map_err(|error| error.to_string())?;
    crate::round_trip::await_reply(rx, timeout, "Browser snapshot timed out").await?
}

#[cfg(not(target_os = "macos"))]
pub(super) async fn capture(view: Webview, timeout: Duration) -> Result<BrowserImage, String> {
    let _ = (view, timeout);
    Err("Native browser screenshots are not yet supported on this platform".into())
}
