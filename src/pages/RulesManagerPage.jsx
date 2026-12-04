import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, LoaderCircle, Plus, Radio, X } from 'lucide-react';
import { backendApi } from '@/services/backend-api';
import { useCreateRule, useRetireRule, useRules, useUpdateRule } from '@/hooks/useRules';
import { RulesAcceptance } from '@/components/RulesAcceptance';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const EMPTY_FORM = { title: '', body: '', scope: 'GENERAL', scopeId: '', mustAccept: false, published: false };

/**
 * Department Rules Manager (Assignment 12). The assignment doc says "each
 * department head edits only their own department's rules," but no
 * department-head role or department-scoped permission exists anywhere in
 * this codebase (confirmed by research before building this) — only a
 * flat, inert DEPARTMENT_HEAD label in Admin's role catalog. Rather than
 * invent a department-ownership model the project doesn't have, this page
 * is gated Administrator-only (a safe superset of every future department
 * head) until that role is actually modeled — a project-owner decision,
 * per the doc's own Section 9 pattern, not something to guess at here.
 *
 * Rule content is served by the deployed backend; the explicit mock
 * environment keeps a local fixture store for offline development/tests.
 */
export function RulesManagerPage({ token }) {
  const rulesQuery = useRules(token);
  const sectorsQuery = useQuery({
    queryKey: ['sectors', token],
    queryFn: ({ signal }) => backendApi.sectors(token, signal),
    enabled: Boolean(token),
  });
  const createRule = useCreateRule(token);
  const updateRule = useUpdateRule(token);
  const retireRule = useRetireRule(token);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [previewId, setPreviewId] = useState(null);
  const [retireTargetId, setRetireTargetId] = useState(null);

  const rules = rulesQuery.data ?? [];
  const sectors = sectorsQuery.data ?? [];
  const previewRule = rules.find((rule) => rule.id === previewId);
  const retireTarget = rules.find((rule) => rule.id === retireTargetId);

  async function confirmRetire() {
    if (!retireTargetId) return;
    try {
      await retireRule.mutateAsync(retireTargetId);
    } catch {
      // ErrorBanner above surfaces the mutation error
    } finally {
      setRetireTargetId(null);
    }
  }

  function set(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function startEdit(rule) {
    setEditingId(rule.id);
    setForm({ title: rule.title, body: rule.body, scope: rule.scope, scopeId: rule.scopeId ?? '', mustAccept: rule.mustAccept, published: rule.published });
    setShowForm(true);
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!form.title.trim() || !form.body.trim()) return;
    const body = {
      title: form.title.trim(),
      body: form.body.trim(),
      scope: form.scope,
      scopeId: form.scope === 'SECTOR' ? form.scopeId || null : null,
      mustAccept: form.mustAccept,
    };
    try {
      if (editingId) {
        // Keep whatever published state the rule already had — editing a draft
        // to fix wording shouldn't publish it, and editing a live rule shouldn't retire it.
        await updateRule.mutateAsync({ id: editingId, ...body, published: form.published });
      } else {
        await createRule.mutateAsync({ ...body, published: false });
      }
      setShowForm(false);
    } catch {
      // ErrorBanner below surfaces the mutation error
    }
  }

  async function confirmRetire() {
    if (!retireTarget) return;
    try {
      await retireRule.mutateAsync(retireTarget.id);
      setRetireTarget(null);
    } catch {
      // The confirmation dialog displays the mutation error.
    }
  }

  const mutationError = createRule.error || updateRule.error || retireRule.error;

  return (
    <div className="live-page page-enter rules-manager-page">
      <div className="live-page-heading">
        <div>
          <p className="eyebrow">PLATFORM</p>
          <h1>Department Rules Manager</h1>
          <p>General and department-specific rules shown at the point of request, with required accept tick-boxes.</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="btn btn-primary" onClick={startCreate} disabled={!rulesQuery.isSuccess}>
            <Plus size={15} />New rule
          </button>
        </div>
      </div>

      {rulesQuery.isError && (
        <div className="api-error api-error-banner" role="alert">
          {rulesQuery.error instanceof Error ? rulesQuery.error.message : 'Could not load rules.'}
        </div>
      )}
      {mutationError && !showForm && !retireTarget && <div className="api-error api-error-banner" role="alert">{mutationError.message || 'Could not save the rule.'}</div>}

      <Dialog
        open={showForm}
        onOpenChange={(open) => { if (!open) setShowForm(false); }}
      >
        <DialogContent className="rules-editor-dialog">
          <DialogHeader className="rules-editor-header">
            <span className="rules-editor-icon" aria-hidden="true">
              {editingId ? <Pencil size={20} /> : <Plus size={20} />}
            </span>
            <p className="rules-editor-eyebrow">{editingId ? 'RULE SETTINGS' : 'RULES · PLATFORM'}</p>
            <DialogTitle className="rules-editor-title">{editingId ? 'Edit rule' : 'Create a rule'}</DialogTitle>
            <DialogDescription className="rules-editor-description">
              {editingId
                ? 'Update the wording or scope. Saving changes will preserve this rule’s current publish status.'
                : 'Write a clear rule for submitters. New rules are saved as drafts until published.'}
            </DialogDescription>
          </DialogHeader>
          {mutationError && (
            <div className="rules-editor-error" role="alert">
              {mutationError.message || 'Could not save the rule.'}
            </div>
          )}
          <form className="rules-editor-form" onSubmit={onSubmit}>
            <label className="form-field">Title*
              <input required value={form.title} onChange={set('title')} />
            </label>
            <label className="form-field">Scope*
              <select value={form.scope} onChange={set('scope')}>
                <option value="GENERAL">General (UniPod-wide)</option>
                <option value="SECTOR">A specific department</option>
              </select>
            </label>
            {form.scope === 'SECTOR' && (
              <label className="form-field">Department*
                <select required value={form.scopeId} onChange={set('scopeId')}>
                  <option value="" disabled>Choose a department</option>
                  {sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
                </select>
              </label>
            )}
            <label className="form-field" style={{ gridColumn: '1 / -1' }}>Wording*
              <textarea required rows={3} value={form.body} onChange={set('body')} />
            </label>
            <label className="management-checkbox" style={{ gridColumn: '1 / -1' }}>
              <input type="checkbox" checked={form.mustAccept} onChange={set('mustAccept')} />
              Must be explicitly accepted (shows a required tick-box)
            </label>
            <div className="form-actions">
              <DialogClose asChild>
                <button type="button" className="btn btn-outline">Cancel</button>
              </DialogClose>
              <button type="submit" className="btn btn-primary" disabled={createRule.isPending || updateRule.isPending}>
                {editingId ? (form.published ? 'Save changes' : 'Save draft') : 'Create as draft'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <section className="live-panel tx-table-panel">
        <div className="live-table-wrap">
          <table className="live-table">
            <thead>
              <tr>
                <th>TITLE</th>
                <th>SCOPE</th>
                <th>MUST ACCEPT</th>
                <th>VERSION</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {rulesQuery.isSuccess && rules.map((rule) => (
                <tr key={rule.id}>
                  <td><b className="tx-strong">{rule.title}</b></td>
                  <td>{rule.scope === 'GENERAL' ? 'General' : sectors.find((sector) => sector.id === rule.scopeId)?.name ?? rule.scopeId}</td>
                  <td>{rule.mustAccept ? 'Yes' : 'No'}</td>
                  <td>v{rule.version}</td>
                  <td>{rule.published ? <span className="tx-status tx-positive"><i aria-hidden="true" />Published</span> : <span className="tx-status tx-neutral"><i aria-hidden="true" />Draft</span>}</td>
                  <td className="tx-row-actions">
                    <button type="button" className="btn tx-ghost tx-action-preview" aria-haspopup="dialog" onClick={() => setPreviewId(rule.id)}><Eye size={13} />Preview</button>
                    <button type="button" className="btn tx-ghost tx-action-edit" onClick={() => startEdit(rule)}>Edit</button>
                    {rule.published ? (
                      <button type="button" className="btn tx-ghost" disabled={retireRule.isPending} onClick={() => setRetireTargetId(rule.id)}>Retire</button>
                    ) : (
                      <button type="button" className="btn tx-ghost tx-action-publish" disabled={updateRule.isPending} onClick={() => updateRule.mutateAsync({ id: rule.id, published: true }).catch(() => {})}>
                        <Radio size={13} />Publish
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {rulesQuery.isLoading && (
                <tr>
                  <td colSpan={6} className="rules-manager-loading-cell">
                    <div className="rules-manager-table-skeleton" role="status" aria-label="Loading department rules" aria-busy="true">
                      <div className="rules-manager-table-skeleton__row rules-manager-table-skeleton__head" aria-hidden="true">
                        {[0, 1, 2, 3, 4, 5].map((column) => <Skeleton key={column} />)}
                      </div>
                      {Array.from({ length: 4 }, (_, row) => (
                        <div className="rules-manager-table-skeleton__row" key={row} aria-hidden="true">
                          <div className="rules-manager-table-skeleton__title">
                            <Skeleton />
                            <Skeleton />
                          </div>
                          <Skeleton />
                          <Skeleton />
                          <Skeleton />
                          <Skeleton />
                          <div className="rules-manager-table-skeleton__actions">
                            <Skeleton />
                            <Skeleton />
                            <Skeleton />
                          </div>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}
              {rulesQuery.isSuccess && rules.length === 0 && (
                <tr><td colSpan={6} className="live-empty">No rules created yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <AlertDialog
        open={Boolean(retireTargetId)}
        onOpenChange={(open) => {
          if (!open && !retireRule.isPending) setRetireTargetId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retire this rule?</AlertDialogTitle>
            <AlertDialogDescription>
              {retireTarget
                ? `"${retireTarget.title}" will stop being shown anywhere it's currently required or referenced. This can't be undone — republish it as a new draft if needed later.`
                : "This rule will stop being shown anywhere it's currently required or referenced."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <button type="button" className="btn btn-outline" disabled={retireRule.isPending} onClick={() => setRetireTargetId(null)}>
              Keep published
            </button>
            <button type="button" className="btn btn-primary" disabled={retireRule.isPending} onClick={() => void confirmRetire()}>
              {retireRule.isPending ? <LoaderCircle size={14} className="spin" /> : null}
              Confirm retire
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {previewRule && (
        <div role="dialog" aria-modal="true" className="ops-modal-overlay" onClick={() => setPreviewId(null)}>
          <div className="ops-modal" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head">
              <div><span className="ops-modal-eyebrow">Preview</span><h3>How this rule is shown</h3></div>
              <button type="button" onClick={() => setPreviewId(null)} className="ops-modal-close" aria-label="Close"><X size={16} /></button>
            </div>
          )}
          <AlertDialogFooter className="rules-retire-footer">
            <AlertDialogCancel className="rules-retire-cancel" disabled={retireRule.isPending}>
              Keep published
            </AlertDialogCancel>
            <button
              type="button"
              className="rules-retire-confirm"
              disabled={retireRule.isPending || !retireTarget}
              onClick={() => void confirmRetire()}
            >
              {retireRule.isPending ? 'Retiring…' : 'Retire rule'}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={Boolean(previewRule)}
        onOpenChange={(open) => { if (!open) setPreviewId(null); }}
      >
        <DialogContent className="rules-preview-dialog">
          {previewRule && (
            <>
              <DialogHeader className="rules-preview-header">
                <span className="rules-preview-icon" aria-hidden="true"><Eye size={21} /></span>
                <p className="rules-preview-eyebrow">RULE PREVIEW</p>
                <DialogTitle className="rules-preview-title">How this rule appears to users</DialogTitle>
                <DialogDescription className="rules-preview-description">
                  Review the wording and acceptance details shown during submission.
                </DialogDescription>
              </DialogHeader>

              <div className="rules-preview-meta">
                <span className="rules-preview-scope">
                  {previewRule.scope === 'GENERAL'
                    ? 'General · UniPod-wide'
                    : sectors.find((sector) => sector.id === previewRule.scopeId)?.name ?? previewRule.scopeId ?? 'Department-specific'}
                </span>
                <span className={`rules-preview-status ${previewRule.published ? 'is-published' : 'is-draft'}`}>
                  <i aria-hidden="true" />{previewRule.published ? 'Published' : 'Draft'}
                </span>
                <span className="rules-preview-version">Version {previewRule.version}</span>
              </div>

              <section className="rules-preview-content" aria-label="Rule wording preview">
                <div className="rules-preview-content-heading">
                  <span>Rule wording</span>
                  <small>As shown to submitters</small>
                </div>
                <RulesAcceptance rules={[previewRule]} readOnly />
              </section>

              {previewRule.mustAccept && (
                <div className="rules-preview-acknowledgment">
                  <span className="rules-preview-checkbox" aria-hidden="true" />
                  <div>
                    <b>Acceptance required</b>
                    <p>Users must confirm they have read and accept this rule.</p>
                  </div>
                </div>
              )}

              <div className="rules-preview-footer">
                <span>Preview only · no rule settings will be changed</span>
                <DialogClose asChild>
                  <button type="button" className="rules-preview-done">Done</button>
                </DialogClose>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
