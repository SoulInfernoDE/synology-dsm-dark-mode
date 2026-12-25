/* Dark Mode for DSM: apps with a page of their own (Synology Drive, Office,
 * Calendar, Contacts). DSM starts only that app there and skips its list of
 * apps to start automatically, so this asks DSM to start the Dark Mode app as
 * well. DSM's web server puts these lines in front of a file that only such
 * pages load, see rules.sh. The original follows below, fresh with every
 * request. */
(function () {
  var APP = "SYNO.SDS.DarkMode.Instance";
  // Pages the theme was checked with. Not here: Synology Photos and Chat have
  // dark themes of their own, File Station and Note Station get the stylesheet
  // from DSM. Opened with an address of its own (/drive), Drive first has the
  // name of that address and its own one later.
  var PAGES = ["SYNO.SDS.Drive.Application", "SYNO.SDS.SheetStation.Application", "SYNO.Cal.Application", "SYNO.Contacts.AppInstance",
    "SYNO.SDS.Office.Doc.Application", "SYNO.SDS.Office.Sheet.Application", "SYNO.SDS.Office.Presentation.Application"];
  var PACKAGES = ["DarkMode", "dsm-dark-mode"];  // from GitHub, from SynoCommunity
  var tries = 0;
  var login = false;

  // The login page of such an app: DSM links the stylesheet of the theme only
  // into its own login page.
  function linkStyles(i) {
    if (!PACKAGES[i] || document.querySelector('link[href*="/' + PACKAGES[i] + '/style.css"]')) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "webman/3rdparty/" + PACKAGES[i] + "/style.css";
    link.onerror = function () { link.remove(); linkStyles(i + 1); };
    document.head.appendChild(link);
  }

  // true: done, or nothing to do on this page
  function start() {
    var sds = window.SYNO && window.SYNO.SDS;
    var session = sds && sds.Session;
    if (session && session.isLogined === false && !login) {
      login = true;
      linkStyles(0);
    }
    if (!session || !session.standalone || !session.isLogined) return false;
    if (PAGES.indexOf(session.standaloneAppName) < 0) return true;
    // DSM drops a start silently as long as it does not know yet which apps
    // and packages the user may use.
    var app = sds.Config.FnMap[APP];
    if (!sds.AppLaunch || !sds.AppMgr || !app || !sds.StatusNotifier.isAppEnabled(APP)) return false;
    // Older versions of Dark Mode expect the desktop.
    if (!app.config.webApps) return true;
    sds.AppLaunch(APP, { autoCenter: true });
    return true;
  }
  (function wait() {
    var done = false;
    try { done = start(); } catch (e) { /* not ready; never in the way of the original file */ }
    if (!done && (login || tries++ < 1200)) setTimeout(wait, login ? 250 : 50);
  })();
})();
<!--# include virtual="$dsm_dark_original" -->
