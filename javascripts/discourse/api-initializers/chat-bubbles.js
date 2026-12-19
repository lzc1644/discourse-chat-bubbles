import { run } from "@ember/runloop";
import { apiInitializer } from "discourse/lib/api";
import { getOwnerWithFallback } from "discourse/lib/get-owner";
import { i18n } from "discourse-i18n";
import ChatBubbleToggle, {
  restoreBubbleMode,
} from "../components/chat-bubble-toggle.gjs";

const MEMBERSHIP_PAGE_SIZE = 50;
const RENDER_DEBOUNCE_MS = 120;
const RECEIPT_AVATAR_SIZE = 40;
const RECEIPT_PANEL_GAP = 8;
const MORE_ACTIONS = ".chat-message-actions .more-buttons.secondary-actions";
const MENU_GAP = 8;

function onBubbleMenuToggle(event) {
  const menu = event.currentTarget;
  // Reopening the same message can coalesce close and open into one toggle.
  menu
    .querySelectorAll(".cb-menu-reactions, .cb-menu-action")
    .forEach((item) => item.remove());
  if (!menu.open) {
    delete menu.dataset.cbContextMenu;
    menu.removeEventListener("toggle", onBubbleMenuToggle);
    return;
  }

  const body = menu.querySelector(".select-kit-body");
  const scroller = menu.closest(".chat-messages-scroller") || document.documentElement;
  const x = Number(menu.dataset.cbX);
  const y = Number(menu.dataset.cbY);

  // SelectKit renders its options and the reaction bar in separate passes.
  const observer = new ResizeObserver(() => {
    if (!menu.isConnected) {
      observer.disconnect();
      return;
    }

    const bounds = scroller.getBoundingClientRect();
    const top = Math.max(0, bounds.top) + MENU_GAP;
    const bottom = Math.min(window.innerHeight, bounds.bottom) - MENU_GAP;
    const left = Math.max(0, bounds.left) + MENU_GAP;
    const right =
      Math.min(window.innerWidth, bounds.left + scroller.clientWidth) - MENU_GAP;

    // Chat's transformed scroller can be the fixed-position containing block.
    body.style.removeProperty("--cb-menu-position");
    body.style.setProperty("--cb-menu-height", `${bottom - top}px`);
    const rect = body.getBoundingClientRect();
    const menuX =
      x + MENU_GAP + rect.width <= right
        ? x + MENU_GAP
        : Math.max(left, x - MENU_GAP - rect.width);
    const menuY = Math.max(top, Math.min(y + MENU_GAP, bottom - rect.height));
    body.style.setProperty(
      "--cb-menu-position",
      `${menuX - rect.left}px ${menuY - rect.top}px`
    );
  });
  observer.observe(body);
  observer.observe(scroller);
  menu.addEventListener("toggle", () => observer.disconnect(), { once: true });

  const shortcuts = document.createDocumentFragment();
  for (const [selector, label] of [
    [".reply-btn", "chat.reply"],
    [".bookmark-btn", "chat.bookmark_message"],
  ]) {
    const action = menu.parentElement.querySelector(`:scope > ${selector}`);
    if (!action) {
      continue;
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "cb-menu-action btn btn-flat select-kit-row";
    const icon = action.querySelector("svg");
    const labelKey = icon.classList.contains("bookmark-icon__bookmarked")
      ? "chat.bookmark_message_edit"
      : label;
    button.append(icon.cloneNode(true), i18n(labelKey));
    button.addEventListener("click", () => {
      menu.querySelector("summary").click();
      action.click();
    });
    shortcuts.append(button);
  }
  body.prepend(shortcuts);

  const actions = menu.parentElement.querySelectorAll(
    ":scope > .chat-message-reaction, :scope > .react-btn"
  );
  if (!actions.length) {
    return;
  }

  const bar = document.createElement("div");
  bar.className = "cb-menu-reactions";
  for (const action of actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-flat";
    button.title = action.title;
    button.ariaLabel = action.ariaLabel || action.title;
    button.classList.toggle("reacted", action.classList.contains("reacted"));
    button.append(action.querySelector("img, svg").cloneNode(true));
    button.addEventListener("click", () => {
      if (action.classList.contains("react-btn")) {
        // Keep the toolbar mounted until Chat's deferred picker action runs.
        const interaction = getOwnerWithFallback().lookup(
          "service:interacted-chat-message"
        );
        interaction.emojiPickerOpen = true;
      }
      action.click();
    });
    bar.append(button);
  }
  body.prepend(bar);
}

function openBubbleMenu(event) {
  const bubble = event.target.closest(".chat-message > .chat-message-content");
  const selection = window.getSelection();
  if (
    !bubble ||
    event.defaultPrevented ||
    event.shiftKey ||
    event.target.closest(
      "a, button, img:not(.emoji), video, audio, input, textarea, [contenteditable]"
    ) ||
    (!selection.isCollapsed && selection.containsNode(bubble, true))
  ) {
    return;
  }

  const row = bubble.closest(
    ".chat-message-container.-persisted:not(.-not-interactive, .-selectable)"
  );
  if (!row) {
    return;
  }

  const openMenu = document.querySelector(`${MORE_ACTIONS}[open]`);
  if (openMenu) {
    run(() => openMenu.querySelector("summary").click());
  }

  // A right-click can arrive before Chat has rendered the hover toolbar.
  if (!row.querySelector(".chat-message-actions")) {
    run(() => row.dispatchEvent(new MouseEvent("mousemove")));
  }

  const menu = row.querySelector(MORE_ACTIONS);
  if (!menu) {
    return;
  }

  event.preventDefault();

  menu.dataset.cbContextMenu = "";
  menu.dataset.cbX = event.clientX;
  menu.dataset.cbY = event.clientY;
  menu.addEventListener("toggle", onBubbleMenuToggle);
  menu.querySelector("summary").click();
}

export default apiInitializer("0.11.1", (api) => {
  const chat = api.container.lookup("service:chat");
  if (chat) {
    const site = api.container.lookup("service:site");
    if (site.desktopView) {
      restoreBubbleMode();
      api.renderInOutlet("chat-channel-navbar-actions", ChatBubbleToggle);
    }

    document.addEventListener("contextmenu", (event) => {
      if (site.desktopView) {
        openBubbleMenu(event);
      }
    });
    api.registerValueTransformer(
      "chat-message-secondary-actions",
      ({ value }) => {
        if (site.mobileView) {
          return value;
        }

        return [
          { id: "copyText", name: i18n("chat.copy_text"), icon: "clipboard" },
          ...value,
        ];
      }
    );
  }

  if (!chat || !settings.enable_read_receipts) {
    return;
  }

  const chatApi = api.container.lookup("service:chat-api");
  const currentUser = api.getCurrentUser();

  if (!chatApi || !currentUser || !chat.userCanChat) {
    return;
  }

  const state = {
    activeChannelId: null,
    membershipCache: new Map(),
    observer: null,
    renderTimeout: null,
    pollTimer: null,
    renderInFlight: false,
    pendingRender: false,
    forceNextMembershipRefresh: false,
    openPanel: null,
    busSubscription: null,
    readStateWarningShown: false,
  };

  function maxAvatarsToShow() {
    return Math.max(1, Number(settings.read_receipt_max_avatars || 3));
  }

  function readReceiptRefreshIntervalMs() {
    return Number(settings.read_receipt_refresh_interval_seconds) * 1000;
  }

  function getAvatarUrl(user, size = RECEIPT_AVATAR_SIZE) {
    const template = user?.avatar_template;
    if (!template) {
      return null;
    }

    if (template.includes("{size}")) {
      return template.replace("{size}", size);
    }

    return template;
  }

  function getDisplayName(user) {
    return user?.name || user?.username || "Unknown";
  }

  function getFallbackChar(user) {
    const name = getDisplayName(user);
    return name.charAt(0).toUpperCase();
  }

  function formatSeenTime(lastViewedAt) {
    if (!(lastViewedAt instanceof Date) || Number.isNaN(lastViewedAt.getTime())) {
      return "--:--";
    }

    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(lastViewedAt);
  }

  function normalizeMembership(rawMembership) {
    const user = rawMembership?.user;
    const userId = Number(user?.id);
    if (!Number.isInteger(userId) || userId === currentUser.id) {
      return null;
    }

    const lastReadMessageId = Number(
      rawMembership?.lastReadMessageId ?? rawMembership?.last_read_message_id
    );
    if (!Number.isInteger(lastReadMessageId)) {
      return null;
    }

    const lastViewedAtRaw =
      rawMembership?.lastViewedAt ?? rawMembership?.last_viewed_at;
    const lastViewedAt = lastViewedAtRaw ? new Date(lastViewedAtRaw) : null;

    return {
      user,
      userId,
      lastReadMessageId,
      lastViewedAt:
        lastViewedAt instanceof Date && !Number.isNaN(lastViewedAt.getTime())
          ? lastViewedAt
          : null,
    };
  }

  function membershipHasReadState(rawMembership) {
    return (
      rawMembership?.lastReadMessageId !== undefined ||
      rawMembership?.last_read_message_id !== undefined
    );
  }

  function warnMissingReadState() {
    if (state.readStateWarningShown) {
      return;
    }

    state.readStateWarningShown = true;
    // eslint-disable-next-line no-console
    console.warn(
      "[chat-bubbles] Discourse did not expose channel membership read state; read receipt avatars cannot be rendered by this theme component on this Discourse version."
    );
  }

  async function fetchMembershipsForChannel(channelId) {
    const membershipsCollection = chatApi.listChannelMemberships(channelId, {
      limit: MEMBERSHIP_PAGE_SIZE,
    });

    while (true) {
      const previousLength = membershipsCollection.items.length;
      await membershipsCollection.load({ limit: MEMBERSHIP_PAGE_SIZE });

      if (!membershipsCollection.loadMoreURL) {
        break;
      }

      if (
        membershipsCollection.totalRows &&
        membershipsCollection.items.length >= membershipsCollection.totalRows
      ) {
        break;
      }

      // Collection 在没有更多数据时不会追加 items；用长度变化结束分页，避免固定页数上限。
      if (membershipsCollection.items.length === previousLength) {
        break;
      }
    }

    if (
      membershipsCollection.items.length > 0 &&
      !membershipsCollection.items.some((membership) =>
        membershipHasReadState(membership)
      )
    ) {
      warnMissingReadState();
    }

    return membershipsCollection.items
      .map((membership) => normalizeMembership(membership))
      .filter(Boolean);
  }

  async function getMemberships(channelId, { force = false } = {}) {
    const cacheEntry = state.membershipCache.get(channelId);
    const now = Date.now();
    const isCacheFresh =
      cacheEntry &&
      cacheEntry.memberships &&
      now - cacheEntry.fetchedAt < readReceiptRefreshIntervalMs();

    if (!force && isCacheFresh) {
      return cacheEntry.memberships;
    }

    if (cacheEntry?.inFlightPromise) {
      return cacheEntry.inFlightPromise;
    }

    const inFlightPromise = fetchMembershipsForChannel(channelId)
      .then((memberships) => {
        state.membershipCache.set(channelId, {
          memberships,
          fetchedAt: Date.now(),
          inFlightPromise: null,
        });
        return memberships;
      })
      .catch((error) => {
        // eslint-disable-next-line no-console
        console.warn("[chat-bubbles] Failed to fetch chat memberships", error);
        state.membershipCache.set(channelId, {
          memberships: cacheEntry?.memberships || [],
          fetchedAt: cacheEntry?.fetchedAt || 0,
          inFlightPromise: null,
        });
        return cacheEntry?.memberships || [];
      });

    state.membershipCache.set(channelId, {
      memberships: cacheEntry?.memberships || [],
      fetchedAt: cacheEntry?.fetchedAt || 0,
      inFlightPromise,
    });

    return inFlightPromise;
  }

  // Portal layer: panels render here to escape message stacking contexts
  function getPortalLayer() {
    let layer = document.getElementById("cb-read-receipt-portal");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "cb-read-receipt-portal";
      document.body.appendChild(layer);
    }
    return layer;
  }

  function closeAllReceiptPanels() {
    if (!state.openPanel) {
      return;
    }

    const { panel, receipt, trigger } = state.openPanel;
    state.openPanel = null;

    // Wrap DOM mutations to prevent MutationObserver self-trigger
    mutateWithoutObserver(() => {
      panel.hidden = true;
      // Return panel to its origin receipt for DOM lifecycle management
      if (receipt.isConnected) {
        receipt.appendChild(panel);
      }
      receipt.classList.remove("is-open");
      if (trigger) {
        trigger.setAttribute("aria-expanded", "false");
      }
    });
  }

  function buildAvatar(user, className, size) {
    const avatarUrl = getAvatarUrl(user, size);
    if (avatarUrl) {
      const avatar = document.createElement("img");
      avatar.className = className;
      avatar.src = avatarUrl;
      avatar.alt = getDisplayName(user);
      avatar.loading = "lazy";
      return avatar;
    }

    const fallback = document.createElement("span");
    fallback.className = `${className}-fallback`;
    fallback.textContent = getFallbackChar(user);
    return fallback;
  }

  function sortReadersBySeenTime(readers) {
    return [...readers].sort((left, right) => {
      return (
        (right.lastViewedAt?.getTime() || 0) - (left.lastViewedAt?.getTime() || 0)
      );
    });
  }

  function buildReadersSignature(readers) {
    return readers
      .map((reader) => {
        return `${reader.userId}:${reader.lastReadMessageId}:${
          reader.lastViewedAt?.getTime() || 0
        }`;
      })
      .join("|");
  }

  function buildReceiptElement(sortedReaders, signature) {
    const compactReaders = sortedReaders.slice(0, maxAvatarsToShow());
    const remainingCount = sortedReaders.length - compactReaders.length;
    const peopleLabel = sortedReaders.length === 1 ? "person" : "people";

    const receipt = document.createElement("div");
    receipt.className = "cb-read-receipt";

    const trigger = document.createElement("button");
    trigger.className = "cb-read-receipt__trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-expanded", "false");

    const avatars = document.createElement("span");
    avatars.className = "cb-read-receipt__avatars";
    compactReaders.forEach((reader) => {
      avatars.appendChild(buildAvatar(reader.user, "cb-read-receipt__avatar", 24));
    });
    trigger.appendChild(avatars);

    if (remainingCount > 0) {
      const extra = document.createElement("span");
      extra.className = "cb-read-receipt__extra";
      extra.textContent = `+${remainingCount}`;
      trigger.appendChild(extra);
    }

    const panel = document.createElement("div");
    panel.className = "cb-read-receipt__panel";
    panel.hidden = true;

    const title = document.createElement("h4");
    title.className = "cb-read-receipt__title";
    title.textContent = `Seen by ${sortedReaders.length} ${peopleLabel}`;
    panel.appendChild(title);

    const list = document.createElement("div");
    list.className = "cb-read-receipt__list";

    sortedReaders.forEach((reader) => {
      const item = document.createElement("div");
      item.className = "cb-read-receipt__item";

      item.appendChild(
        buildAvatar(reader.user, "cb-read-receipt__item-avatar", RECEIPT_AVATAR_SIZE)
      );

      const content = document.createElement("div");
      content.className = "cb-read-receipt__item-content";

      const name = document.createElement("span");
      name.className = "cb-read-receipt__item-name";
      name.textContent = getDisplayName(reader.user);
      content.appendChild(name);

      const time = document.createElement("span");
      time.className = "cb-read-receipt__item-time";
      time.textContent = formatSeenTime(reader.lastViewedAt);
      content.appendChild(time);

      item.appendChild(content);
      list.appendChild(item);
    });

    panel.appendChild(list);

    receipt.appendChild(trigger);
    receipt.appendChild(panel);

    receipt.dataset.signature = signature;

    return receipt;
  }

  function removeAllReadReceipts() {
    document.querySelectorAll(".cb-read-receipt").forEach((receipt) => {
      receipt.remove();
    });
  }

  function positionReceiptPanel(trigger, panel) {
    const triggerRect = trigger.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();

    // Use viewport coordinates consistently (panel is in body portal, position: fixed)
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;

    const panelWidth = panelRect.width || Math.min(320, vw - 32);
    const panelHeight = panelRect.height;

    // Horizontal: center on trigger, clamp to viewport edges
    let left = triggerRect.left + triggerRect.width / 2 - panelWidth / 2;
    left = Math.max(
      RECEIPT_PANEL_GAP,
      Math.min(left, vw - panelWidth - RECEIPT_PANEL_GAP)
    );

    // Vertical: prefer above trigger, fall back to below if insufficient space
    let top = triggerRect.top - panelHeight - RECEIPT_PANEL_GAP;
    if (top < RECEIPT_PANEL_GAP) {
      top = triggerRect.bottom + RECEIPT_PANEL_GAP;
    }
    top = Math.max(
      RECEIPT_PANEL_GAP,
      Math.min(top, vh - panelHeight - RECEIPT_PANEL_GAP)
    );

    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  function getReadersForMessage(memberships, messageId) {
    return memberships.filter((membership) => {
      return membership.lastReadMessageId >= messageId;
    });
  }

  // Pause MutationObserver during our own DOM writes to prevent self-triggered renders
  function mutateWithoutObserver(fn) {
    if (state.observer) {
      state.observer.disconnect();
    }
    try {
      fn();
    } finally {
      if (state.observer) {
        state.observer.observe(document.body, {
          childList: true,
          subtree: true,
        });
      }
    }
  }

  function syncReadReceiptsInDom(memberships) {
    const containers = document.querySelectorAll(
      ".chat-message-container.is-by-current-user[data-id]"
    );

    if (memberships.length === 0) {
      closeAllReceiptPanels();
      mutateWithoutObserver(() => removeAllReadReceipts());
      return;
    }

    const membershipsSortedBySeenTime = sortReadersBySeenTime(memberships);
    const activeContainerIds = new Set();

    // Track whether the currently-open panel's receipt gets replaced
    const openReceipt = state.openPanel?.receipt;
    let openReceiptSurvived = false;

    mutateWithoutObserver(() => {
      containers.forEach((container) => {
        const messageId = Number(container.dataset.id);
        if (!Number.isInteger(messageId)) {
          return;
        }

        activeContainerIds.add(String(messageId));
        const readers = getReadersForMessage(membershipsSortedBySeenTime, messageId);
        const existingReceipt = container.querySelector(".cb-read-receipt");

        if (readers.length === 0) {
          if (existingReceipt === openReceipt) {
            closeAllReceiptPanels();
          }
          existingReceipt?.remove();
          return;
        }

        const signature = buildReadersSignature(readers);

        if (existingReceipt?.dataset.signature === signature) {
          if (existingReceipt === openReceipt) {
            openReceiptSurvived = true;
          }
          return;
        }

        const nextReceipt = buildReceiptElement(readers, signature);

        if (existingReceipt) {
          if (existingReceipt === openReceipt) {
            closeAllReceiptPanels();
          }
          existingReceipt.replaceWith(nextReceipt);
        } else {
          container.appendChild(nextReceipt);
        }
      });

      document.querySelectorAll(".chat-message-container .cb-read-receipt").forEach(
        (receipt) => {
          const messageContainer = receipt.closest(".chat-message-container");
          const messageId = messageContainer?.dataset?.id;
          if (!messageId || !activeContainerIds.has(messageId)) {
            if (receipt === openReceipt) {
              closeAllReceiptPanels();
            }
            receipt.remove();
          }
        }
      );
    });

    // If the open receipt was neither replaced nor removed, keep the panel visible
    if (openReceipt && !openReceiptSurvived && state.openPanel?.receipt === openReceipt) {
      // Receipt was replaced/removed — panel already closed above
    }
  }

  async function doRender({ forceMembershipRefresh = false } = {}) {
    if (state.renderInFlight) {
      state.pendingRender = true;
      state.forceNextMembershipRefresh =
        state.forceNextMembershipRefresh || forceMembershipRefresh;
      return;
    }

    state.renderInFlight = true;

    try {
      const channelId = Number(chat.activeChannel?.id);

      if (!Number.isInteger(channelId)) {
        state.activeChannelId = null;
        removeAllReadReceipts();
        closeAllReceiptPanels();
        return;
      }

      if (state.activeChannelId !== channelId) {
        state.activeChannelId = channelId;
        state.forceNextMembershipRefresh = true;
        closeAllReceiptPanels();
        subscribeToChannel(channelId);
      }

      const memberships = await getMemberships(channelId, {
        force: forceMembershipRefresh || state.forceNextMembershipRefresh,
      });

      state.forceNextMembershipRefresh = false;
      syncReadReceiptsInDom(memberships);
    } finally {
      state.renderInFlight = false;

      if (state.pendingRender) {
        const shouldForceMembershipRefresh = state.forceNextMembershipRefresh;
        state.pendingRender = false;
        state.forceNextMembershipRefresh = false;
        doRender({ forceMembershipRefresh: shouldForceMembershipRefresh });
      }
    }
  }

  function scheduleRender({ forceMembershipRefresh = false } = {}) {
    if (forceMembershipRefresh) {
      state.forceNextMembershipRefresh = true;
    }

    if (state.renderTimeout) {
      clearTimeout(state.renderTimeout);
    }

    state.renderTimeout = setTimeout(() => {
      state.renderTimeout = null;
      doRender({ forceMembershipRefresh: state.forceNextMembershipRefresh });
    }, RENDER_DEBOUNCE_MS);
  }

  function onDocumentClick(event) {
    const trigger = event.target.closest(".cb-read-receipt__trigger");
    if (trigger) {
      event.preventDefault();

      const receipt = trigger.closest(".cb-read-receipt");
      const wasOpen = receipt?.classList.contains("is-open");

      closeAllReceiptPanels();

      if (!wasOpen && receipt) {
        const panel = receipt.querySelector(".cb-read-receipt__panel");
        if (panel) {
          // Portal: move panel to body layer to escape stacking contexts
          // Wrapped in mutateWithoutObserver to prevent self-triggered render cycle
          mutateWithoutObserver(() => {
            getPortalLayer().appendChild(panel);
            receipt.classList.add("is-open");
            trigger.setAttribute("aria-expanded", "true");
            panel.hidden = false;
          });

          // Double-rAF ensures browser completes layout before measurement
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              if (panel.hidden) {
                return;
              }
              positionReceiptPanel(trigger, panel);
            });
          });

          state.openPanel = { panel, receipt, trigger };
        }
      }

      return;
    }

    // Close if clicking outside receipt trigger and portal panel
    if (
      !event.target.closest(".cb-read-receipt") &&
      !event.target.closest("#cb-read-receipt-portal")
    ) {
      closeAllReceiptPanels();
    }
  }

  function onDocumentKeydown(event) {
    if (event.key === "Escape") {
      closeAllReceiptPanels();
    }
  }

  // MessageBus integration for faster read-state updates
  function subscribeToChannel(channelId) {
    const messageBus = api.container.lookup("service:message-bus");
    if (!messageBus) {
      return;
    }

    // Unsubscribe from previous channel
    if (state.busSubscription) {
      messageBus.unsubscribe(
        state.busSubscription.channel,
        state.busSubscription.callback
      );
      state.busSubscription = null;
    }

    const channel = `/chat/${channelId}`;
    const callback = (busData) => {
      const type = busData?.type;
      if (
        type === "sent" ||
        type === "processed" ||
        type === "edit" ||
        type === "delete" ||
        type === "restore" ||
        type === "self"
      ) {
        scheduleRender({ forceMembershipRefresh: true });
      }
    };

    messageBus.subscribe(channel, callback);
    state.busSubscription = { channel, callback };
  }

  function setup() {
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onDocumentKeydown);

    // Close panel when the chat area scrolls (trigger moves but fixed panel stays).
    // Ignore scroll events originating from inside the panel itself (user scrolling the list).
    document.addEventListener(
      "scroll",
      (event) => {
        if (
          state.openPanel &&
          !event.target.closest?.("#cb-read-receipt-portal") &&
          event.target !== state.openPanel.panel &&
          !state.openPanel.panel.contains(event.target)
        ) {
          closeAllReceiptPanels();
        }
      },
      { capture: true, passive: true }
    );

    state.observer = new MutationObserver(() => {
      scheduleRender();
    });
    state.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    state.pollTimer = setInterval(() => {
      scheduleRender({ forceMembershipRefresh: true });
    }, readReceiptRefreshIntervalMs());

    scheduleRender({ forceMembershipRefresh: true });
  }

  setup();
});
