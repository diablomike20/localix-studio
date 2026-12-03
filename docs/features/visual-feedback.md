# Annotate a live preview

Visual Feedback captures element context and available source locations from a Localix preview and
puts them in the message you are writing in the chat. Use it to point at a live element, describe a
visual change, and give your agent DOM details and any source hints the page provides.

**Scope:** A probe-connected Localix preview is required. Arbitrary browser tabs and desktop windows
are outside this boundary.

![A real application preview in the browser beside the chat](../assets/screenshots/browser/agent-preview--2026-12-03.png)

_Preview captured after **Just browse → Review release** changed the demo page status to **Ready for
review**. This frame does not show a feedback comment._

## What you can do

| Action                   | Mechanism                                                                                           | Boundary                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Comment on one element   | Click an element to capture its selector, DOM path, text, role, styles, rectangle, and source hint. | Source resolution and the automatic JPEG are best-effort.                            |
| Add selected text        | Select page text in Visual Feedback mode; it goes into the chat's message immediately.              | Text quick-add creates no screenshot.                                                |
| Mark empty space         | Drag a rectangle to capture its viewport coordinates.                                               | A region has no element selector or source location.                                 |
| Mark several elements    | Drag across elements to retain leaf selectors and discard wrapping ancestors.                       | The capture records one primary element plus a bounded member list.                  |
| Comment on the screen    | Sweep across most of the window to capture the whole page instead of a part of it.                  | A sweep that wide discards any text selection it crossed on the way.                 |
| Collect review comments  | Each observation is written into the chat's message box as text, with an optional screenshot.       | Adding does not send a turn. Commented elements carry a quiet page tint.             |
| Revisit a comment        | Point at a tinted element to read its number and note; click it to edit or delete the comment.      | Deleting the comment removes its tint; the text in the message box is yours to edit. |
| Check responsive layouts | Pin the iframe to a named CSS viewport size and rotate its width and height.                        | This changes layout size only, not browser or device identity.                       |

## How it works

The API injects a browser probe into HTML before the preview loads. Static files receive the probe
from the loopback static server. HTTP and HTTPS previews can receive it through a loopback reverse
proxy that forwards page requests, assets, and WebSocket traffic.

### The proxied page and its app

The proxy serves the app under the app's own host name (`localhost` for `localhost`, `127.0.0.1` for
`127.0.0.1`) on a port of its own. Cookies belong to a host name, not a port, so the app's cookies,
`HttpOnly` session cookies included, apply to the proxied page. The port is derived from the app's
address and stays the same across Localix restarts, so the page's local storage survives them. If
that port is taken, the proxy moves to another one; the page's storage starts empty there, but its
cookies still apply.

The proxy tells the app its own name. `Host` is the app's, and an `Origin` or `Referer` of the
proxied page reaches the app as the app's own origin, so the app's CSRF check accepts its own forms
and requests. Any other origin reaches the app unchanged, and the app refuses it as it would without
the proxy. The proxy never follows a redirect itself; the browser does. A redirect to the app's own
address keeps the page on the proxy, and a redirect to another site, such as a sign-in provider,
leaves for that site.

OAuth sign-in works with this. The provider sends the browser to the app's registered address, so
after sign-in the frame shows the app at its real address, without Visual Feedback, until the
preview is opened again. Where the app keeps sign-in state in local or session storage instead of a
cookie, a flow started on the proxied page cannot finish there. In the desktop app, **Open
directly** shows the page at its real address, outside the proxy, for flows like these.

In the desktop app on macOS and Linux, when the page you are using leaves for another site, such as
the provider's sign-in page, the tab becomes a native page at that address, without Visual Feedback,
so the sign-in shows inside Localix and returns to the app in the same tab. Links in the chat and
the rest of the app are not affected.

The probe and host UI establish a per-load `postMessage` channel. Turning Visual Feedback on sends a
mode change through that channel, so it does not reload a connected preview. A page reload creates a
new handshake; a comment being written survives it, and the new page is asked to find its element
again so the card follows it.

While commenting, the page receives no presses: clicks, mouse and touch presses stop at the probe,
so a control under the pointer is picked rather than operated. The probe draws in its own shadow
root above the page and re-measures on scroll, resize and DOM changes, so outlines and tints follow
layout shifts and re-rendered elements.

### Capture and source resolution

| Priority | Source mechanism                                                                         | Result                                                        |
| -------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1        | Source attributes such as `data-source-loc`, inspector attributes, or `data-source-file` | File, line, column, or component id when supplied             |
| 2        | React fiber `_debugSource` or the JSX `__source` property                                | File, line, column, and component when the dev build has them |
| 3        | The static entry file served by Localix                                                  | File-level fallback without a resolved line                   |

The capture also records a generated selector, readable DOM path, component ancestry when React
exposes it, nearby text, an identifying opening tag, and a compact computed-style snapshot. The host
writes each observation as a bounded Markdown snippet, with its screenshot as an image, into the
message box of the Localix Code chat. Your own words in the box stay as they were, and focus stays
in the preview.

Picking an element opens a note card anchored to it, the way commenting on a sentence does. The note
is optional: the screenshot already identifies the element, so an empty note attaches "look at
this", and typing sharpens it. Selecting text needs no card or extra attach button: the words become
a comment immediately, bounded to 500 UTF-16 code units. Text quick-add captures no screenshot.

What was written into the message box is the chat's own draft: read it, edit it or delete it there
before you send. Editing a comment in the preview writes the new text into the box again, beside the
earlier one, and deleting a comment removes only its mark on the page. On the page itself, every
commented element carries one quiet tint, the preview's version of a highlighted sentence. Text
surfaces and the preview run the same review-comment mechanism.

Capture text is clamped before it reaches the chat. Secret-shaped tokens are replaced, and URL
credentials, queries, and fragments are removed. The host repeats this scrub when building the
message.

### Element screenshots

For an element pick, the probe rasterizes the element and surrounding page context into a JPEG. It
waits briefly for loaded web fonts, embeds them into the render, preserves the cloned page's own
background, and uses the nearest painted ancestor only as the JPEG alpha backdrop. The render
happens inside the preview page, so it does not request screen-capture permission or include the
surrounding Localix workspace. Probe outlines are filtered from the cloned DOM.

A shot of the page root is the VIEWPORT, not the document: it renders the root at window size,
offset by the current scroll. Rendering a long document instead was slow enough to exceed the
eight-second budget and return no picture at all, and a comment about the screen means the part of
it you can see.

### Server state

The preview shows whatever its URL returns. It does not watch the server, start it, or stop it: a
stopped server shows the browser's own error page until you start it again yourself and choose
**Reload page**.

## Configuration

If the **Live preview** introduction appears, choose **Just browse** to interact with the page or
**Visual Feedback** to select an element for an observation. You can change mode later in the
toolbar.

The compact browser toolbar keeps navigation and actions in one row. Enter an HTTP(S) address, a
local host and port, a relative route, or search text in **Browser address** and press Enter. Escape
discards address edits. Reload stays beside the address; Visual Feedback and the frame size form one
group on the right, dev-server ports and the external browser another. Tabs close from the tab
strip. Frame-size and port menus use separate aligned columns for names and dimensions.

Scrolling a selected element keeps the same comment draft and focus. The comment card adapts to the
available frame width; text context can be attached with keyboard activation as well as a pointer.
The attach action waits for screenshot preparation to finish.

Visual Feedback has no settings key. Its controls live in the preview toolbar; what has been added
is reviewed in the chat's message box.

| Control             | Effect                                                                 | Availability                                             |
| ------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------- |
| **Visual Feedback** | Toggles element selection without reloading a connected preview.       | Enabled when a probe is connected or can be loaded       |
| **Page frame size** | Chooses responsive fill, phone, tablet, laptop, or desktop dimensions. | Available on every page                                  |
| **Rotate frame**    | Swaps the selected fixed width and height.                             | Hidden for responsive fill                               |
| **Attach feedback** | Writes the observation, with its screenshot, into the chat's message.  | Requires a selected capture and a project; note optional |
| **Open directly**   | Shows a proxied page at its real address, without Visual Feedback.     | Desktop app, on a page served through the proxy          |

| Preview input                 | Probe path                                                                | Boundary                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Static HTML served by Localix | The loopback static server injects the probe into the HTML response.      | Only files below the selected static root are served; dotfiles and dot-directories answer 404, except `/.well-known/`. |
| HTTP or HTTPS preview         | A loopback reverse proxy injects the probe and presents the app's origin. | Loopback upstreams only; the proxy removes CSP and frame-blocking headers.                                             |
| Frame-blocked preview         | The UI shows a blocked-state card and can engage the injecting proxy.     | Frame-busting script, bot protection, or an unreachable origin can still prevent use.                                  |

## Limits

- Source mapping is best-effort. Production React bundles and non-React pages may provide no
  file-and-line data; a Localix-served static file supplies only a file-level fallback.
- Element screenshots re-render DOM through a canvas path rather than copying compositor pixels.
  Cross-origin images without suitable CORS access can be omitted, and rasterization can fail.
- The redaction pass recognizes configured secret patterns; it is not a general classification
  system for every sensitive string visible in a page.
- Fixed frame sizes do not emulate a mobile user agent, device pixel ratio, touch input, sensors, or
  browser-specific rendering.
- The injecting proxy binds to loopback, forwards upstream cookies and request bodies, and removes
  CSP and frame-blocking response headers. Use it only with preview origins you trust.
- The proxied page has another origin than the app. A sign-in redirect returns to the app's real
  address, and state the app keeps in local or session storage is not shared between the two.
- Browsers block `SameSite=Lax` and `Strict` cookies in a frame whose site differs from the Localix
  window's, for example a `localhost` app while Localix runs on `127.0.0.1`. Sign-in then fails in
  the frame, with or without the proxy. Use **Open directly** in the desktop app.
- Hosted sign-in providers refuse to be framed. In the desktop app on macOS and Linux, a page you
  are using that navigates to one switches its tab to the native page at the provider's address, and
  the provider's redirect back lands in that tab. A page that redirects by itself asks before it
  opens the system browser. On Windows the frame shows the provider's refusal; use **Open
  directly**.
- The Localix API refuses every request that arrives through a preview proxy.
- A probe build or handshake failure leaves the page viewable but removes element picking from that
  preview.

## Related guides

- [Use the workspace](workspace.md)

## Source of truth

- [Selection gestures and text bound](https://github.com/localixai/localix-studio/blob/main/packages/visual-feedback/src/selection/fsm.ts)
- [Probe capture](https://github.com/localixai/localix-studio/blob/main/packages/visual-feedback/src/probe/capture.ts)
- [Layered source resolution](https://github.com/localixai/localix-studio/blob/main/packages/visual-feedback/src/source/index.ts)
- [Capture redaction and limits](https://github.com/localixai/localix-studio/blob/main/packages/visual-feedback/src/core/redact.ts)
- [Host bridge](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/inspector/ui/useVisualFeedback.ts)
- [Review comments in the preview](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/inspector/ui/VisualFeedbackLayer.tsx)
- [Static and proxied probe injection](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/preview/preview-probe.ts)
