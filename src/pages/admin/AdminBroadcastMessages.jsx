import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Link2,
  Megaphone,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import EmptyState from '@/components/common/EmptyState';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  buildNotificationReaderUrl,
  createBroadcastMessage,
  getLocalizedResponseLabel,
  hasResponseOptions,
  listBroadcastMessages,
  listBroadcastResponses,
  summarizeResponseCounts,
} from '@/services/broadcastMessagesService';
import { listAllMinistriesAdmin } from '@/services/ministriesService';
import { listMinistryMembers } from '@/services/userMinistriesService';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const RESPONSE_PRESETS = {
  yesNo: { en: ['Yes', 'No'], am: ['አዎ', 'ነው'] },
  okNo: { en: ['OK', 'No'], am: ['እሺ', 'ነው'] },
  oneTwoThree: { en: ['1', '2', '3'], am: ['1', '2', '3'] },
};

const emptyOptionRow = () => ({ en: '', am: '' });

function actorFromProfile(user, profile) {
  return {
    uid: user?.uid,
    displayName: profile?.displayName || user?.displayName || user?.email || 'Staff',
  };
}

async function copyText(text, onSuccess, onError) {
  try {
    await navigator.clipboard.writeText(text);
    onSuccess();
  } catch {
    onError();
  }
}

function BroadcastHistoryRow({ broadcast, ministries, t, pickLocalized, language }) {
  const [expanded, setExpanded] = useState(false);
  const [responses, setResponses] = useState([]);
  const [targetMemberCount, setTargetMemberCount] = useState(null);
  const [loadingResponses, setLoadingResponses] = useState(false);

  const ministryLabels = useMemo(
    () =>
      broadcast.ministryIds
        .map((id) => {
          const m = ministries.find((item) => item.id === id);
          return m ? pickLocalized(m, 'navLabel') || m.slug : id;
        })
        .filter(Boolean),
    [broadcast.ministryIds, ministries, pickLocalized],
  );

  const loadResponses = useCallback(async () => {
    setLoadingResponses(true);
    try {
      const [rows, ...memberLists] = await Promise.all([
        listBroadcastResponses(broadcast.id),
        ...broadcast.ministryIds.map((id) => listMinistryMembers(id)),
      ]);
      setResponses(rows);
      const uids = new Set();
      memberLists.flat().forEach((m) => uids.add(m.uid));
      setTargetMemberCount(uids.size);
    } catch {
      setResponses([]);
      setTargetMemberCount(null);
    } finally {
      setLoadingResponses(false);
    }
  }, [broadcast.id, broadcast.ministryIds]);

  useEffect(() => {
    if (expanded && hasResponseOptions(broadcast)) {
      loadResponses();
    }
  }, [expanded, broadcast, loadResponses]);

  const optionCounts = useMemo(
    () => summarizeResponseCounts(responses, broadcast.responseOptions),
    [responses, broadcast.responseOptions],
  );

  const handleCopyLink = () => {
    copyText(
      buildNotificationReaderUrl(broadcast.id),
      () => toast.success(t('admin.messages.broadcasts.linkCopied')),
      () => toast.error(t('admin.messages.broadcasts.linkCopyError')),
    );
  };

  return (
    <div className="border-b border-border last:border-b-0">
      <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-medium text-foreground">{pickLocalized(broadcast, 'title')}</p>
          <p className="text-xs text-muted-foreground">
            {formatDate(broadcast.createdAt, 'MMM d, yyyy · h:mm a')}
            {' · '}
            {ministryLabels.join(', ')}
          </p>
          {hasResponseOptions(broadcast) && (
            <Badge variant="secondary" className="text-[10px]">
              {t('admin.messages.broadcasts.hasResponses')}
            </Badge>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleCopyLink}>
            <Copy className="h-3.5 w-3.5" />
            {t('admin.messages.broadcasts.copyLink')}
          </Button>
          {hasResponseOptions(broadcast) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {t('admin.messages.broadcasts.viewResponses')}
            </Button>
          )}
        </div>
      </div>

      {expanded && hasResponseOptions(broadcast) && (
        <div className="border-t border-border bg-muted/20 px-4 py-4">
          {loadingResponses ? (
            <LoadingSpinner size="md" center />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                {broadcast.responseOptions.map((label, index) => (
                  <span key={label} className="rounded-full border border-border bg-card px-2.5 py-1">
                    {label}: <strong className="text-foreground">{optionCounts[index] ?? 0}</strong>
                  </span>
                ))}
                {targetMemberCount != null && (
                  <span className="rounded-full border border-border bg-card px-2.5 py-1">
                    {t('admin.messages.broadcasts.noResponse')}:{' '}
                    <strong className="text-foreground">
                      {Math.max(0, targetMemberCount - responses.length)}
                    </strong>
                  </span>
                )}
              </div>

              {responses.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('admin.messages.broadcasts.noResponsesYet')}</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border bg-card">
                  <table className="w-full min-w-[420px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-3 py-2 font-semibold">{t('admin.messages.broadcasts.colMember')}</th>
                        <th className="px-3 py-2 font-semibold">{t('admin.messages.broadcasts.colEmail')}</th>
                        <th className="px-3 py-2 font-semibold">{t('admin.messages.broadcasts.colResponse')}</th>
                        <th className="px-3 py-2 font-semibold">{t('admin.messages.broadcasts.colUpdated')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {responses.map((row) => (
                        <tr key={row.id} className="border-b border-border/70 last:border-b-0">
                          <td className="px-3 py-2">{row.displayName || '—'}</td>
                          <td className="px-3 py-2 text-muted-foreground">{row.email || '—'}</td>
                          <td className="px-3 py-2">
                            {getLocalizedResponseLabel(row, language) || '—'}
                          </td>
                          <td className="px-3 py-2 text-xs text-muted-foreground">
                            {formatDate(row.updatedAt || row.createdAt, 'MMM d, yyyy · h:mm a')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminBroadcastMessages() {
  const { t, pickLocalized, language } = useLanguage();
  const { user, profile } = useAuth();
  const actor = useMemo(() => actorFromProfile(user, profile), [user, profile]);

  const [ministries, setMinistries] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [lastShareUrl, setLastShareUrl] = useState('');

  const [title, setTitle] = useState('');
  const [titleAm, setTitleAm] = useState('');
  const [body, setBody] = useState('');
  const [bodyAm, setBodyAm] = useState('');
  const [selectedMinistryIds, setSelectedMinistryIds] = useState([]);
  const [includeResponses, setIncludeResponses] = useState(false);
  const [responseRows, setResponseRows] = useState([emptyOptionRow(), emptyOptionRow()]);

  const refresh = useCallback(() => {
    setLoading(true);
    Promise.all([listBroadcastMessages(), listAllMinistriesAdmin()])
      .then(([items, mins]) => {
        setBroadcasts(items);
        setMinistries(mins.filter((m) => m.enabled !== false));
      })
      .catch(() => {
        setBroadcasts([]);
        setMinistries([]);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(refresh, [refresh]);

  const toggleMinistry = (ministryId) => {
    setSelectedMinistryIds((prev) =>
      prev.includes(ministryId) ? prev.filter((id) => id !== ministryId) : [...prev, ministryId],
    );
  };

  const updateResponseRow = (index, field, value) => {
    setResponseRows((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const addResponseRow = () => {
    if (responseRows.length >= 6) return;
    setResponseRows((rows) => [...rows, emptyOptionRow()]);
  };

  const removeResponseRow = (index) => {
    if (responseRows.length <= 2) return;
    setResponseRows((rows) => rows.filter((_, i) => i !== index));
  };

  const applyPreset = (presetKey) => {
    const preset = RESPONSE_PRESETS[presetKey];
    if (!preset) return;
    setIncludeResponses(true);
    setResponseRows(preset.en.map((en, i) => ({ en, am: preset.am[i] ?? en })));
  };

  const resetCompose = () => {
    setTitle('');
    setTitleAm('');
    setBody('');
    setBodyAm('');
    setSelectedMinistryIds([]);
    setIncludeResponses(false);
    setResponseRows([emptyOptionRow(), emptyOptionRow()]);
  };

  const handleSend = async (event) => {
    event.preventDefault();
    setSending(true);
    setLastShareUrl('');
    try {
      const created = await createBroadcastMessage(
        {
          title,
          titleAm,
          body,
          bodyAm,
          ministryIds: selectedMinistryIds,
          includeResponses,
          responseOptionRows: includeResponses ? responseRows : [],
        },
        actor,
      );
      const url = buildNotificationReaderUrl(created.id);
      setLastShareUrl(url);
      toast.success(t('admin.messages.broadcasts.sent'));
      resetCompose();
      refresh();
    } catch (err) {
      toast.error(err?.message || t('admin.messages.broadcasts.sendError'));
    } finally {
      setSending(false);
    }
  };

  const handleCopyLastLink = () => {
    if (!lastShareUrl) return;
    copyText(
      lastShareUrl,
      () => toast.success(t('admin.messages.broadcasts.linkCopied')),
      () => toast.error(t('admin.messages.broadcasts.linkCopyError')),
    );
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSend}
        className="space-y-5 rounded-lg border border-border bg-card p-4 md:p-5"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-primary">
            {t('admin.messages.broadcasts.composeTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">{t('admin.messages.broadcasts.composeHint')}</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="broadcast-title">{t('admin.messages.broadcasts.titleEn')}</Label>
            <Input
              id="broadcast-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="broadcast-title-am">{t('admin.messages.broadcasts.titleAm')}</Label>
            <Input
              id="broadcast-title-am"
              value={titleAm}
              onChange={(e) => setTitleAm(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="broadcast-body">{t('admin.messages.broadcasts.bodyEn')}</Label>
            <Textarea
              id="broadcast-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              rows={6}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="broadcast-body-am">{t('admin.messages.broadcasts.bodyAm')}</Label>
            <Textarea
              id="broadcast-body-am"
              value={bodyAm}
              onChange={(e) => setBodyAm(e.target.value)}
              required
              rows={6}
            />
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-foreground">
            {t('admin.messages.broadcasts.ministries')}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ministries.map((ministry) => (
              <label
                key={ministry.id}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-md border border-border/70 px-3 py-2 text-sm',
                  selectedMinistryIds.includes(ministry.id) && 'border-primary/40 bg-primary/5',
                )}
              >
                <Checkbox
                  checked={selectedMinistryIds.includes(ministry.id)}
                  onCheckedChange={() => toggleMinistry(ministry.id)}
                />
                <span>{pickLocalized(ministry, 'navLabel') || ministry.slug}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                {t('admin.messages.broadcasts.includeResponses')}
              </p>
              <p className="text-xs text-muted-foreground">{t('admin.messages.broadcasts.includeResponsesHint')}</p>
            </div>
            <Switch checked={includeResponses} onCheckedChange={setIncludeResponses} />
          </div>

          {includeResponses && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => applyPreset('yesNo')}>
                  {t('admin.messages.broadcasts.presetYesNo')}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => applyPreset('okNo')}>
                  {t('admin.messages.broadcasts.presetOkNo')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => applyPreset('oneTwoThree')}
                >
                  {t('admin.messages.broadcasts.preset123')}
                </Button>
              </div>

              {responseRows.map((row, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{t('admin.messages.broadcasts.optionEn')}</Label>
                    <Input
                      value={row.en}
                      onChange={(e) => updateResponseRow(index, 'en', e.target.value)}
                      required={includeResponses}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{t('admin.messages.broadcasts.optionAm')}</Label>
                    <Input
                      value={row.am}
                      onChange={(e) => updateResponseRow(index, 'am', e.target.value)}
                      required={includeResponses}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={responseRows.length <= 2}
                    onClick={() => removeResponseRow(index)}
                    aria-label={t('admin.messages.broadcasts.removeOption')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}

              {responseRows.length < 6 && (
                <Button type="button" variant="outline" size="sm" onClick={addResponseRow}>
                  <Plus className="h-3.5 w-3.5" />
                  {t('admin.messages.broadcasts.addOption')}
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={sending || selectedMinistryIds.length === 0}>
            <Send className="h-4 w-4" />
            {sending ? t('common.loading') : t('admin.messages.broadcasts.send')}
          </Button>
        </div>

        {lastShareUrl && (
          <div className="flex flex-col gap-2 rounded-md border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <Link2 className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate font-mono text-xs">{lastShareUrl}</span>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleCopyLastLink}>
              <Copy className="h-3.5 w-3.5" />
              {t('admin.messages.broadcasts.copyLink')}
            </Button>
          </div>
        )}
      </form>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-primary">
          {t('admin.messages.broadcasts.historyTitle')}
        </h2>
        {loading ? (
          <LoadingSpinner size="lg" center />
        ) : broadcasts.length === 0 ? (
          <EmptyState icon={Megaphone} title={t('admin.messages.broadcasts.emptyHistory')} />
        ) : (
          <div className="overflow-hidden rounded-md border border-border bg-card">
            {broadcasts.map((broadcast) => (
              <BroadcastHistoryRow
                key={broadcast.id}
                broadcast={broadcast}
                ministries={ministries}
                t={t}
                pickLocalized={pickLocalized}
                language={language}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
