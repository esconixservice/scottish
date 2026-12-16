"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUp, type LucideIcon, Pencil, Plus, Trash2, WifiOff } from "lucide-react";
import { type ComponentType, type ReactNode, useState } from "react";
import { Drawer } from "@/components/admin/Overlay";
import { useToast } from "@/components/admin/Toaster";
import { AdminButton, AdminCard, EmptyState, PageHeader, Skeleton, Switch } from "@/components/admin/ui";
import { adminKeys, type ContentApi } from "@/lib/admin-api";
import { errorMessage } from "@/lib/api-error";
import { ConfirmDialog } from "../booking-actions";

export interface ContentItem {
  id: string;
  isVisible: boolean;
  sortOrder: number;
}

/** A form for one item. Calls onSubmit with the API input; the manager saves it. */
export type ContentFormComponent<Item, Input> = ComponentType<{
  item: Item | null;
  pending: boolean;
  error: string | null;
  onSubmit: (input: Input) => void;
  onCancel: () => void;
}>;

interface ContentManagerProps<Item extends ContentItem, Input> {
  name: "membership" | "offers";
  api: ContentApi<Item, Input>;
  title: string;
  subtitle: string;
  noun: string;
  emptyIcon: LucideIcon;
  emptyDescription: string;
  itemLabel: (item: Item) => string;
  renderItem: (item: Item) => ReactNode;
  Form: ContentFormComponent<Item, Input>;
  /** Extra panel between the header and the list (e.g. the membership card subtitle). */
  intro?: ReactNode;
}

/**
 * Shared admin screen for the display-only lists: add, edit, hide/show,
 * delete and move up/down. Order is saved as the full id list.
 */
export function ContentManager<Item extends ContentItem, Input>({
  name,
  api,
  title,
  subtitle,
  noun,
  emptyIcon,
  emptyDescription,
  itemLabel,
  renderItem,
  Form,
  intro,
}: ContentManagerProps<Item, Input>) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const key = adminKeys.content(name);
  const list = useQuery({ queryKey: key, queryFn: api.list });
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);

  const items = [...(list.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: key });
  const onError = (error: unknown) => toast({ tone: "error", title: "Not saved", description: errorMessage(error) });

  const save = useMutation({
    mutationFn: ({ item, input }: { item: Item | null; input: Input }) => (item ? api.update(item.id, input) : api.create(input)),
    onSuccess: (_saved, { item }) => {
      toast({ tone: "success", title: item ? `${noun} updated` : `${noun} added` });
      setEditing(null);
    },
    onSettled: refresh,
  });
  const toggle = useMutation({
    mutationFn: (item: Item) => api.update(item.id, { isVisible: !item.isVisible } as unknown as Partial<Input>),
    onMutate: (item) => {
      queryClient.setQueryData<Item[]>(key, (current) => current?.map((entry) => (entry.id === item.id ? { ...entry, isVisible: !item.isVisible } : entry)));
    },
    onError,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (item: Item) => api.remove(item.id),
    onSuccess: () => toast({ tone: "success", title: `${noun} deleted` }),
    onError,
    onSettled: refresh,
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => api.reorder(ids),
    onMutate: (ids) => {
      queryClient.setQueryData<Item[]>(key, (current) =>
        current?.map((entry) => ({ ...entry, sortOrder: ids.indexOf(entry.id) })),
      );
    },
    onError,
    onSettled: refresh,
  });

  const move = (index: number, direction: -1 | 1) => {
    const ids = items.map((item) => item.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorder.mutate(ids);
  };

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <AdminButton icon={Plus} onClick={() => setEditing("new")}>
            Add {noun.toLowerCase()}
          </AdminButton>
        }
      />
      {intro}

      {list.isPending ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-40 rounded-card-sm" />
          ))}
        </div>
      ) : list.isError ? (
        <AdminCard>
          <EmptyState
            icon={WifiOff}
            title={`Couldn't load ${title.toLowerCase()}`}
            description={errorMessage(list.error)}
            action={<AdminButton onClick={() => void list.refetch()}>Try again</AdminButton>}
          />
        </AdminCard>
      ) : items.length === 0 ? (
        <AdminCard>
          <EmptyState
            icon={emptyIcon}
            title={`No ${title.toLowerCase()} yet`}
            description={emptyDescription}
            action={
              <AdminButton icon={Plus} onClick={() => setEditing("new")}>
                Add {noun.toLowerCase()}
              </AdminButton>
            }
          />
        </AdminCard>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {items.map((item, index) => {
            const label = itemLabel(item);
            return (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index, 10) * 0.035, duration: 0.3 }}
                className={`flex flex-col overflow-hidden rounded-card-sm border bg-white shadow-admin ${item.isVisible ? "border-felt/10" : "border-dashed border-ink/25"}`}
              >
                <div className={`flex-1 ${item.isVisible ? "" : "opacity-55"}`}>{renderItem(item)}</div>
                <div className="flex items-center gap-1 border-t border-felt/8 px-3 py-2">
                  <Switch checked={item.isVisible} label={`${label} visible on the website`} onChange={() => toggle.mutate(item)} />
                  <span className="mr-auto ml-2 text-xs font-semibold text-ink/55">{item.isVisible ? "Shown" : "Hidden"}</span>
                  <AdminButton size="sm" variant="ghost" className="!px-2" aria-label={`Move ${label} up`} disabled={index === 0 || reorder.isPending} onClick={() => move(index, -1)}>
                    <ArrowUp aria-hidden className="size-4" />
                  </AdminButton>
                  <AdminButton size="sm" variant="ghost" className="!px-2" aria-label={`Move ${label} down`} disabled={index === items.length - 1 || reorder.isPending} onClick={() => move(index, 1)}>
                    <ArrowDown aria-hidden className="size-4" />
                  </AdminButton>
                  <AdminButton size="sm" variant="ghost" className="!px-2" aria-label={`Edit ${label}`} onClick={() => setEditing(item)}>
                    <Pencil aria-hidden className="size-4" />
                  </AdminButton>
                  <AdminButton size="sm" variant="ghost" className="!px-2" aria-label={`Delete ${label}`} onClick={() => setDeleting(item)}>
                    <Trash2 aria-hidden className="size-4" />
                  </AdminButton>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}

      <Drawer open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? `Add ${noun.toLowerCase()}` : `Edit ${noun.toLowerCase()}`}>
        {editing !== null && (
          <Form
            key={editing === "new" ? "new" : editing.id}
            item={editing === "new" ? null : editing}
            pending={save.isPending}
            error={save.isError ? errorMessage(save.error) : null}
            onCancel={() => setEditing(null)}
            onSubmit={(input) => save.mutate({ item: editing === "new" ? null : editing, input })}
          />
        )}
      </Drawer>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${noun.toLowerCase()}`}
        description={deleting ? `"${itemLabel(deleting)}" is removed from the website.` : ""}
        confirmLabel="Delete"
        pending={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting);
          setDeleting(null);
        }}
      />
    </div>
  );
}

/** Save/cancel row shared by the content forms. */
export function FormActions({ pending, error, onCancel, disabled }: { pending: boolean; error: string | null; onCancel: () => void; disabled?: boolean }) {
  return (
    <div className="space-y-3 pt-2">
      {error && (
        <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <AdminButton variant="ghost" onClick={onCancel}>
          Cancel
        </AdminButton>
        <AdminButton type="submit" disabled={pending || disabled}>
          {pending ? "Saving…" : "Save"}
        </AdminButton>
      </div>
    </div>
  );
}
