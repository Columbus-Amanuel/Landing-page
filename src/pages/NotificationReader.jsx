import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Home } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import BrandCrossIcon from '@/components/common/BrandCrossIcon';
import LanguageToggle from '@/components/common/LanguageToggle';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import ErrorState from '@/components/common/ErrorState';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  getBroadcastMessageById,
  getLocalizedResponseOptions,
  getMyBroadcastResponse,
  hasResponseOptions,
  submitBroadcastResponse,
} from '@/services/broadcastMessagesService';
import { listAllMinistriesAdmin } from '@/services/ministriesService';
import { listUserMinistries } from '@/services/userMinistriesService';
import { isSuperAdminRole } from '@/lib/roles';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

export default function NotificationReader() {
  const { id } = useParams();
  const { user, profile } = useAuth();
  const { t, pickLocalized, language } = useLanguage();
  const [message, setMessage] = useState(null);
  const [ministries, setMinistries] = useState([]);
  const [userMinistryIds, setUserMinistryIds] = useState(new Set());
  const [myResponse, setMyResponse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submittingIndex, setSubmittingIndex] = useState(null);

  useEffect(() => {
    if (!id || !user?.uid) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      getBroadcastMessageById(id),
      listAllMinistriesAdmin(),
      listUserMinistries(user.uid),
      getMyBroadcastResponse(id, user.uid),
    ])
      .then(([msg, ministryList, memberships, response]) => {
        if (cancelled) return;
        if (!msg) {
          setError('notFound');
          setMessage(null);
          return;
        }
        setMessage(msg);
        setMinistries(ministryList);
        setUserMinistryIds(new Set(memberships.map((m) => m.ministryId)));
        setMyResponse(response);
      })
      .catch(() => {
        if (!cancelled) setError('load');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, user?.uid]);

  const isTargetMember = useMemo(
    () => message?.ministryIds?.some((mid) => userMinistryIds.has(mid)) ?? false,
    [message, userMinistryIds],
  );

  const showBody = isTargetMember || isSuperAdminRole(profile?.role);
  const showResponseUi = isTargetMember && hasResponseOptions(message);
  const localizedOptions = useMemo(
    () => getLocalizedResponseOptions(message, language),
    [message, language],
  );

  const targetMinistryNames = useMemo(() => {
    if (!message?.ministryIds?.length) return '';
    const names = message.ministryIds
      .map((mid) => {
        const m = ministries.find((item) => item.id === mid);
        return m ? pickLocalized(m, 'navLabel') || m.slug : mid;
      })
      .filter(Boolean);
    return names.join(', ');
  }, [message, ministries, pickLocalized]);

  const actor = useMemo(
    () => ({
      uid: user?.uid,
      displayName: profile?.displayName || user?.displayName || user?.email || 'Member',
      email: profile?.email || user?.email || '',
    }),
    [user, profile],
  );

  const handleSelectOption = async (optionIndex) => {
    if (!message || !showResponseUi) return;
    const optionLabelEn = message.responseOptions[optionIndex] ?? '';
    const optionLabelAm = message.responseOptionsAm[optionIndex] ?? optionLabelEn;

    setSubmittingIndex(optionIndex);
    try {
      await submitBroadcastResponse(message.id, {
        optionIndex,
        optionLabelEn,
        optionLabelAm,
        actor,
      });
      setMyResponse({
        optionIndex,
        optionLabelEn,
        optionLabelAm,
        uid: actor.uid,
        displayName: actor.displayName,
        email: actor.email,
      });
      toast.success(t('notifications.responseSaved'));
    } catch {
      toast.error(t('notifications.responseError'));
    } finally {
      setSubmittingIndex(null);
    }
  };

  if (loading) {
    return (
      <ReaderShell>
        <LoadingSpinner size="lg" center />
      </ReaderShell>
    );
  }

  if (error === 'notFound') {
    return (
      <ReaderShell>
        <ErrorState title={t('notifications.notFound')} />
      </ReaderShell>
    );
  }

  if (error || !message) {
    return (
      <ReaderShell>
        <ErrorState title={t('notifications.loadError')} />
      </ReaderShell>
    );
  }

  return (
    <ReaderShell>
      <Card className="w-full max-w-lg border-border/80 shadow-md">
        <CardContent className="space-y-5 px-6 py-8 sm:px-8">
          <header className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              {t('notifications.eyebrow')}
            </p>
            <h1 className="font-hero text-2xl font-semibold leading-tight text-primary md:text-3xl">
              {pickLocalized(message, 'title')}
            </h1>
          </header>

          {showBody ? (
            <>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {pickLocalized(message, 'body')}
              </div>

              {showResponseUi && (
                <div className="space-y-3 border-t border-border pt-5">
                  <p className="text-sm font-medium text-foreground">{t('notifications.chooseResponse')}</p>
                  <div className="flex flex-wrap gap-2">
                    {localizedOptions.map((label, index) => (
                      <Button
                        key={`${index}-${label}`}
                        type="button"
                        variant={myResponse?.optionIndex === index ? 'default' : 'outline'}
                        size="sm"
                        disabled={submittingIndex !== null}
                        onClick={() => handleSelectOption(index)}
                        className={cn(
                          myResponse?.optionIndex === index && 'ring-2 ring-primary/30',
                        )}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  {myResponse && (
                    <p className="text-xs text-muted-foreground">{t('notifications.changeHint')}</p>
                  )}
                </div>
              )}
            </>
          ) : (
            <Alert>
              <AlertDescription>
                {t('notifications.membersOnlyNote').replace('{ministries}', targetMinistryNames || '—')}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </ReaderShell>
  );
}

function ReaderShell({ children }) {
  const { t } = useLanguage();

  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-muted/40 px-4 py-12">
      <div className="absolute inset-0 bg-grid opacity-30" aria-hidden="true" />
      <div className="absolute -left-32 top-12 h-96 w-96 rounded-full bg-primary/15 blur-3xl" aria-hidden="true" />
      <div className="absolute -right-24 -bottom-12 h-96 w-96 rounded-full bg-accent/15 blur-3xl" aria-hidden="true" />

      <div className="relative z-10 mb-6 flex w-full max-w-lg items-center justify-between gap-4">
        <Link
          to={ROUTES.home}
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          <Home className="h-4 w-4" />
          {t('notifications.backHome')}
        </Link>
        <LanguageToggle />
      </div>

      <div className="relative z-10 flex w-full max-w-lg flex-col items-center">
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <BrandCrossIcon size={24} />
        </span>
        {children}
      </div>
    </div>
  );
}
