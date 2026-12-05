/* A click on the extension's icon opens the side panel next to the page.
 * The click is also what lets the panel read and fill that one tab ("activeTab"): the extension has no
 * standing access to any website. */
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ tabId: tab.id });
  // The panel may already be open: tell it that this tab is now allowed.
  chrome.runtime.sendMessage({ type: "granted", tabId: tab.id }).catch(() => {});
});
