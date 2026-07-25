'use client';

import { useState, type FormEvent } from 'react';
import {
  ACTIVITY_TYPES,
  WORKFLOW_ACTION_TYPES,
  WORKFLOW_CONDITION_FIELDS,
  WORKFLOW_EVENTS,
  type ActivityType,
  type CreateWorkflowInput,
  type WorkflowActionType,
  type WorkflowConditionField,
  type WorkflowEvent,
} from '@agentcrm/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const EVENT_LABELS: Record<WorkflowEvent, string> = {
  DEAL_CREATED: 'Deal is created',
  DEAL_UPDATED: 'Deal is updated',
  DEAL_STAGE_CHANGED: 'Deal enters a stage',
  COMPANY_CREATED: 'Company is created',
  CONTACT_CREATED: 'Contact is created',
};

const ACTION_LABELS: Record<WorkflowActionType, string> = {
  CREATE_ACTIVITY: 'Create an Activity',
  GENERATE_AI_EMAIL: 'Generate AI follow-up email',
  GENERATE_AI_NEXT_ACTION: 'Generate AI next-action suggestion',
};

const CONDITION_FIELD_LABELS: Record<WorkflowConditionField, string> = {
  stageName: 'Stage name',
  priority: 'Priority',
  status: 'Status',
  companyIndustry: 'Company industry',
  contactStatus: 'Contact status',
  contactSource: 'Contact source',
};

interface ActionFormValue {
  type: WorkflowActionType;
  title: string;
  content: string;
  activityType: ActivityType;
}

export interface WorkflowFormValues {
  name: string;
  description: string;
  event: WorkflowEvent;
  enabled: boolean;
  useCondition: boolean;
  conditionField: WorkflowConditionField;
  conditionValue: string;
  actions: ActionFormValue[];
}

const EMPTY_ACTION: ActionFormValue = {
  type: 'CREATE_ACTIVITY',
  title: '',
  content: '',
  activityType: 'NOTE',
};

const EMPTY_VALUES: WorkflowFormValues = {
  name: '',
  description: '',
  event: 'DEAL_STAGE_CHANGED',
  enabled: true,
  useCondition: false,
  conditionField: 'stageName',
  conditionValue: '',
  actions: [{ ...EMPTY_ACTION }],
};

function toCreateInput(values: WorkflowFormValues): CreateWorkflowInput {
  return {
    name: values.name.trim(),
    description: values.description.trim() || undefined,
    event: values.event,
    enabled: values.enabled,
    condition:
      values.useCondition && values.conditionValue.trim()
        ? { field: values.conditionField, value: values.conditionValue.trim() }
        : undefined,
    actions: values.actions.map((action) => ({
      type: action.type,
      title:
        action.type === 'CREATE_ACTIVITY' ? action.title.trim() : undefined,
      content:
        action.type === 'CREATE_ACTIVITY' && action.content.trim()
          ? action.content.trim()
          : undefined,
      activityType:
        action.type === 'CREATE_ACTIVITY' ? action.activityType : undefined,
    })),
  };
}

/**
 * The sprint's "simple visual builder": Event → Condition → Actions, all
 * plain form controls — no drag-and-drop, per the sprint brief. Shared by
 * `/automation/new` and `/automation/[id]/edit`; both always submit the
 * complete form state (including the full `actions` array and the
 * `condition`, or its deliberate absence) — see `WorkflowsService.update`'s
 * "full form save" comment for why that convention matters on edit.
 */
export function WorkflowForm({
  initialValues,
  onSubmit,
  submitLabel,
}: {
  initialValues?: Partial<WorkflowFormValues>;
  onSubmit: (input: CreateWorkflowInput) => Promise<void>;
  submitLabel: string;
}) {
  const [values, setValues] = useState<WorkflowFormValues>({
    ...EMPTY_VALUES,
    ...initialValues,
  });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function set<K extends keyof WorkflowFormValues>(
    key: K,
    value: WorkflowFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function updateAction(index: number, patch: Partial<ActionFormValue>) {
    setValues((prev) => ({
      ...prev,
      actions: prev.actions.map((action, i) =>
        i === index ? { ...action, ...patch } : action,
      ),
    }));
  }

  function addAction() {
    setValues((prev) => ({
      ...prev,
      actions: [...prev.actions, { ...EMPTY_ACTION }],
    }));
  }

  function removeAction(index: number) {
    setValues((prev) => ({
      ...prev,
      actions: prev.actions.filter((_, i) => i !== index),
    }));
  }

  function moveAction(index: number, direction: -1 | 1) {
    const target = index + direction;
    setValues((prev) => {
      if (target < 0 || target >= prev.actions.length) return prev;
      const actions = prev.actions.slice();
      const [moved] = actions.splice(index, 1);
      if (moved) actions.splice(target, 0, moved);
      return { ...prev, actions };
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (values.actions.length === 0) {
      setError('Add at least one action.');
      return;
    }
    if (
      values.actions.some(
        (a) => a.type === 'CREATE_ACTIVITY' && a.title.trim() === '',
      )
    ) {
      setError('Every Create Activity action needs a title.');
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit(toCreateInput(values));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Name *" htmlFor="name">
          <Input
            id="name"
            required
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
          />
        </Field>
        <div className="flex items-center gap-2 pt-6">
          <Switch
            id="enabled"
            checked={values.enabled}
            onCheckedChange={(v) => set('enabled', v)}
          />
          <Label htmlFor="enabled">Enabled</Label>
        </div>
      </div>

      <Field label="Description" htmlFor="description">
        <Textarea
          id="description"
          rows={2}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Event</CardTitle>
        </CardHeader>
        <CardContent>
          <Select
            items={Object.fromEntries(
              WORKFLOW_EVENTS.map((e) => [e, EVENT_LABELS[e]]),
            )}
            value={values.event}
            onValueChange={(v) => v && set('event', v as WorkflowEvent)}
          >
            <SelectTrigger id="event" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WORKFLOW_EVENTS.map((event) => (
                <SelectItem key={event} value={event}>
                  {EVENT_LABELS[event]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Condition</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Switch
              id="useCondition"
              checked={values.useCondition}
              onCheckedChange={(v) => set('useCondition', v)}
            />
            <Label htmlFor="useCondition">
              Only run when a field matches a value
            </Label>
          </div>
          {values.useCondition && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                items={Object.fromEntries(
                  WORKFLOW_CONDITION_FIELDS.map((f) => [
                    f,
                    CONDITION_FIELD_LABELS[f],
                  ]),
                )}
                value={values.conditionField}
                onValueChange={(v) =>
                  v && set('conditionField', v as WorkflowConditionField)
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORKFLOW_CONDITION_FIELDS.map((field) => (
                    <SelectItem key={field} value={field}>
                      {CONDITION_FIELD_LABELS[field]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="equals…"
                value={values.conditionValue}
                onChange={(e) => set('conditionValue', e.target.value)}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {values.actions.map((action, index) => (
            <div
              key={index}
              className="flex flex-col gap-3 rounded-lg border p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <Select
                  items={Object.fromEntries(
                    WORKFLOW_ACTION_TYPES.map((t) => [t, ACTION_LABELS[t]]),
                  )}
                  value={action.type}
                  onValueChange={(v) =>
                    v && updateAction(index, { type: v as WorkflowActionType })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WORKFLOW_ACTION_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {ACTION_LABELS[type]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => moveAction(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === values.actions.length - 1}
                    onClick={() => moveAction(index, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => removeAction(index)}
                  >
                    Remove
                  </Button>
                </div>
              </div>

              {action.type === 'CREATE_ACTIVITY' && (
                <div className="flex flex-col gap-3">
                  <Field
                    label="Title * (supports {{dealName}}, {{companyName}}, {{contactName}}, {{stageName}})"
                    htmlFor={`title-${index}`}
                  >
                    <Input
                      id={`title-${index}`}
                      value={action.title}
                      onChange={(e) =>
                        updateAction(index, { title: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Content" htmlFor={`content-${index}`}>
                    <Textarea
                      id={`content-${index}`}
                      rows={2}
                      value={action.content}
                      onChange={(e) =>
                        updateAction(index, { content: e.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label="Activity type"
                    htmlFor={`activityType-${index}`}
                  >
                    <Select
                      items={Object.fromEntries(
                        ACTIVITY_TYPES.map((t) => [t, t]),
                      )}
                      value={action.activityType}
                      onValueChange={(v) =>
                        v &&
                        updateAction(index, { activityType: v as ActivityType })
                      }
                    >
                      <SelectTrigger
                        id={`activityType-${index}`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ACTIVITY_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              )}

              {action.type !== 'CREATE_ACTIVITY' && (
                <p className="text-sm text-muted-foreground">
                  Targets the Deal or Contact from the triggering event —
                  nothing else to configure. Skips itself (logged, not an error)
                  if the event has no matching Deal/Contact.
                </p>
              )}
            </div>
          ))}
          <div>
            <Button type="button" variant="outline" onClick={addAction}>
              Add action
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
