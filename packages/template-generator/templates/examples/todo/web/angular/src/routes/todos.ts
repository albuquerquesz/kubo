import { Component, type ElementRef, signal, viewChild } from "@angular/core";
import { injectMutation, injectQuery } from "@tanstack/angular-query";

import { type client, orpc } from "@/utils/orpc";

type Todo = Awaited<ReturnType<typeof client.todo.getAll>>[number];

@Component({
  selector: "app-todos",
  template: `
    <section class="mx-auto w-full max-w-md px-4 py-10">
      <div class="card p-6">
        <h1 class="text-xl font-semibold">Todo List</h1>
        <p class="mb-4 text-sm text-muted-foreground">Manage your tasks efficiently</p>

        <form class="flex gap-2" (submit)="add($event)">
          <input
            #input
            class="input"
            aria-label="New task"
            placeholder="Add a new task..."
            [value]="text()"
            (input)="text.set(input.value)"
            [readonly]="create.isPending()"
          />
          <button
            type="submit"
            class="button button-primary"
            [disabled]="create.isPending() || !text().trim()"
          >
            Add
          </button>
        </form>
        <p role="alert" class="my-3 text-sm text-destructive">{{ error() }}</p>

        @if (todos.isPending()) {
          <p class="py-4 text-center text-sm text-muted-foreground">Loading...</p>
        } @else if (todos.isError()) {
          <p role="alert" class="py-4 text-center text-sm text-destructive">
            Could not load your todos.
          </p>
        } @else {
          <ul class="grid gap-2">
            @for (todo of todos.data(); track todo.id) {
              <li class="flex items-center justify-between rounded-lg border border-border p-2">
                <label class="flex min-w-0 items-center gap-2 text-sm">
                  <input
                    #box
                    type="checkbox"
                    class="size-4 shrink-0 accent-primary"
                    [checked]="todo.completed"
                    (change)="setCompleted(todo.id, box)"
                  />
                  <span
                    class="wrap-anywhere"
                    [class]="todo.completed ? 'text-muted-foreground line-through' : ''"
                    >{{ todo.text }}</span
                  >
                </label>
                <button
                  type="button"
                  class="button button-ghost size-8 shrink-0 px-0"
                  aria-label="Delete todo"
                  (click)="delete(todo.id)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    class="size-4"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                  </svg>
                </button>
              </li>
            } @empty {
              <li class="py-4 text-center text-sm text-muted-foreground">
                No todos yet. Add one above!
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
})
export class Todos {
  protected readonly text = signal("");
  protected readonly error = signal("");
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>("input");
  protected readonly todos = injectQuery(() => orpc.todo.getAll.queryOptions());
  private readonly refresh = { onSuccess: () => this.todos.refetch() };
  protected readonly create = injectMutation(() => orpc.todo.create.mutationOptions(this.refresh));
  private readonly toggle = injectMutation(() => orpc.todo.toggle.mutationOptions(this.refresh));
  private readonly remove = injectMutation(() => orpc.todo.delete.mutationOptions(this.refresh));

  protected async add(event: SubmitEvent) {
    event.preventDefault();
    const text = this.text().trim();
    if (!text || this.create.isPending()) return;

    const added = await this.save(this.create.mutateAsync({ text }), "Could not add the todo.");
    if (added) this.text.set("");
    this.input().nativeElement.focus();
  }

  protected async setCompleted(id: Todo["id"], box: HTMLInputElement) {
    const completed = box.checked;
    const change = this.toggle.mutateAsync({ id, completed });
    if (await this.save(change, "Could not update the todo.")) return;
    // The list did not change, so the checkbox has to go back by hand.
    box.checked = !completed;
  }

  protected delete(id: Todo["id"]) {
    return this.save(this.remove.mutateAsync({ id }), "Could not delete the todo.");
  }

  /** Waits for a change and tells the person when it fails. */
  private async save(change: Promise<unknown>, message: string) {
    this.error.set("");
    try {
      await change;
      return true;
    } catch {
      this.error.set(`${message} Try again.`);
      return false;
    }
  }
}
