import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";
import { action } from "@ember/object";
import { service } from "@ember/service";
import KeyValueStore from "discourse/lib/key-value-store";
import DButton from "discourse/ui-kit/d-button";

const preferences = new KeyValueStore("chat-bubbles:");

export function restoreBubbleMode() {
  document.documentElement.classList.toggle(
    "cb-native",
    preferences.get("layout") === "native"
  );
}

export default class ChatBubbleToggle extends Component {
  @service site;

  @tracked native = document.documentElement.classList.contains("cb-native");

  @action
  toggle() {
    this.native = document.documentElement.classList.toggle("cb-native");
    preferences.set({ key: "layout", value: this.native ? "native" : "bubbles" });
  }

  <template>
    {{#if this.site.desktopView}}
      <DButton
        class="btn-transparent cb-layout-toggle"
        @icon={{if this.native "far-comments" "comments"}}
        @title={{if
          this.native
          (themePrefix "switch_to_bubbles")
          (themePrefix "switch_to_native")
        }}
        @action={{this.toggle}}
      />
    {{/if}}
  </template>
}
