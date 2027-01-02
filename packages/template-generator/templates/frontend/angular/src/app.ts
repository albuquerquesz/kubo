import { Component } from "@angular/core";
import { RouterOutlet } from "@angular/router";

import { Header } from "@/components/header";

@Component({
  selector: "app-root",
  imports: [Header, RouterOutlet],
  template: `
    <div class="grid min-h-svh grid-rows-[auto_1fr]">
      <app-header />
      <main><router-outlet /></main>
    </div>
  `,
})
export class App {}
