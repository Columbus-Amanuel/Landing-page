import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Save, Calendar } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import BilingualField from '@/components/common/BilingualField';
import EventCoverImage from '@/components/common/EventCoverImage';
import EmptyState from '@/components/common/EmptyState';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import {
  getAllEvents,
  createEvent,
  updateEvent,
  deleteEvent,
} from '@/services/eventsService';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatDate, toDate } from '@/lib/format';
import {
  DEFAULT_EVENT_IMAGE_FRAMING,
  DEFAULT_EVENT_IMAGE_POSITION,
  DEFAULT_EVENT_IMAGE_SCALE,
  DEFAULT_EVENT_IMAGE_TRANSLATE,
  EVENT_IMAGE_POSITIONS,
  EVENT_IMAGE_SCALE_MAX,
  EVENT_IMAGE_SCALE_MIN,
  EVENT_IMAGE_SCALE_STEP,
  EVENT_IMAGE_TRANSLATE_MAX,
  EVENT_IMAGE_TRANSLATE_MIN,
  EVENT_IMAGE_TRANSLATE_STEP,
} from '@/constants/eventImagePositions';

const emptyEvent = {
  title: '',
  titleAm: '',
  description: '',
  descriptionAm: '',
  details: '',
  detailsAm: '',
  location: '',
  locationAm: '',
  date: '',
  imageUrl: '',
  imagePosition: DEFAULT_EVENT_IMAGE_POSITION,
  imageScale: DEFAULT_EVENT_IMAGE_SCALE,
  imageTranslateX: DEFAULT_EVENT_IMAGE_TRANSLATE,
  imageTranslateY: DEFAULT_EVENT_IMAGE_TRANSLATE,
  registrationUrl: '',
};

function toDateInputValue(value) {
  const d = toDate(value);
  if (!d) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toEventFormValues(event) {
  return {
    ...emptyEvent,
    ...event,
    date: toDateInputValue(event?.date),
    imagePosition: event?.imagePosition ?? DEFAULT_EVENT_IMAGE_POSITION,
    imageScale: Number(event?.imageScale ?? DEFAULT_EVENT_IMAGE_SCALE),
    imageTranslateX: Number(event?.imageTranslateX ?? DEFAULT_EVENT_IMAGE_TRANSLATE),
    imageTranslateY: Number(event?.imageTranslateY ?? DEFAULT_EVENT_IMAGE_TRANSLATE),
  };
}

function ImageFramingSlider({ label, value, min, max, step, onChange, formatValue }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <Label className="text-sm font-normal">{label}</Label>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatValue(value)}</span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([next]) => onChange(next)}
      />
    </div>
  );
}

function EventEditor({ event, onSaved, trigger }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(event?.id);

  const { register, handleSubmit, reset, control, watch, setValue, formState: { errors } } = useForm({
    defaultValues: toEventFormValues(event),
  });

  const imageUrl = watch('imageUrl');
  const imagePosition = watch('imagePosition');
  const imageScale = watch('imageScale');
  const imageTranslateX = watch('imageTranslateX');
  const imageTranslateY = watch('imageTranslateY');

  const imageFraming = {
    imagePosition,
    imageScale,
    imageTranslateX,
    imageTranslateY,
  };

  useEffect(() => {
    if (open) reset(toEventFormValues(event));
  }, [open, event, reset]);

  const onSubmit = async (data) => {
    setSaving(true);
    try {
      const payload = {
        ...data,
        date: data.date ? new Date(data.date) : null,
        imageScale: Number(data.imageScale) || DEFAULT_EVENT_IMAGE_SCALE,
        imageTranslateX: Number(data.imageTranslateX) || DEFAULT_EVENT_IMAGE_TRANSLATE,
        imageTranslateY: Number(data.imageTranslateY) || DEFAULT_EVENT_IMAGE_TRANSLATE,
      };
      if (isEdit) {
        await updateEvent(event.id, payload);
      } else {
        await createEvent(payload);
      }
      toast.success(t('admin.flash.saved'));
      setOpen(false);
      onSaved();
    } catch (err) {
      toast.error(err?.message || t('admin.flash.error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? t('admin.events.edit') : t('admin.events.new')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <BilingualField label={t('admin.events.field.title')} nameEn="title" nameAm="titleAm" register={register} required />
          {errors.title && <p className="-mt-2 text-xs text-destructive">{t('common.required')}</p>}
          <BilingualField label={t('admin.events.field.description')} nameEn="description" nameAm="descriptionAm" register={register} textarea rows={2} />
          <BilingualField label={t('admin.events.field.details')} nameEn="details" nameAm="detailsAm" register={register} textarea rows={4} />
          <BilingualField label={t('admin.events.field.location')} nameEn="location" nameAm="locationAm" register={register} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>{t('admin.events.field.date')}</Label>
              <Input type="datetime-local" {...register('date', { required: true })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{t('admin.events.field.imageUrl')}</Label>
              <Input type="url" {...register('imageUrl')} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{t('admin.events.field.imagePosition')}</Label>
            <Controller
              name="imagePosition"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EVENT_IMAGE_POSITIONS.map((position) => (
                      <SelectItem key={position.id} value={position.id}>
                        {t(`admin.events.imagePosition.${position.id}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p className="text-xs text-muted-foreground">{t('admin.events.field.imagePositionHint')}</p>
          </div>

          {imageUrl && (
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/30 p-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium text-foreground">{t('admin.events.field.imageAdjustments')}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setValue('imagePosition', DEFAULT_EVENT_IMAGE_FRAMING.imagePosition);
                    setValue('imageScale', DEFAULT_EVENT_IMAGE_FRAMING.imageScale);
                    setValue('imageTranslateX', DEFAULT_EVENT_IMAGE_FRAMING.imageTranslateX);
                    setValue('imageTranslateY', DEFAULT_EVENT_IMAGE_FRAMING.imageTranslateY);
                  }}
                >
                  {t('admin.events.field.imageReset')}
                </Button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Controller
                  name="imageScale"
                  control={control}
                  render={({ field }) => (
                    <ImageFramingSlider
                      label={t('admin.events.field.imageScale')}
                      value={field.value}
                      min={EVENT_IMAGE_SCALE_MIN}
                      max={EVENT_IMAGE_SCALE_MAX}
                      step={EVENT_IMAGE_SCALE_STEP}
                      onChange={field.onChange}
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                    />
                  )}
                />
                <Controller
                  name="imageTranslateX"
                  control={control}
                  render={({ field }) => (
                    <ImageFramingSlider
                      label={t('admin.events.field.imageTranslateX')}
                      value={field.value}
                      min={EVENT_IMAGE_TRANSLATE_MIN}
                      max={EVENT_IMAGE_TRANSLATE_MAX}
                      step={EVENT_IMAGE_TRANSLATE_STEP}
                      onChange={field.onChange}
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v}%`}
                    />
                  )}
                />
                <Controller
                  name="imageTranslateY"
                  control={control}
                  render={({ field }) => (
                    <ImageFramingSlider
                      label={t('admin.events.field.imageTranslateY')}
                      value={field.value}
                      min={EVENT_IMAGE_TRANSLATE_MIN}
                      max={EVENT_IMAGE_TRANSLATE_MAX}
                      step={EVENT_IMAGE_TRANSLATE_STEP}
                      onChange={field.onChange}
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v}%`}
                    />
                  )}
                />
              </div>
            </div>
          )}

          {imageUrl && (
            <div className="flex flex-col gap-2">
              <Label>{t('admin.events.field.imagePreview')}</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs text-muted-foreground">{t('admin.events.field.imagePreviewCard')}</p>
                  <div className="relative aspect-[16/9] overflow-hidden rounded-lg border border-border bg-muted">
                    <EventCoverImage src={imageUrl} framing={imageFraming} />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs text-muted-foreground">{t('admin.events.field.imagePreviewDetail')}</p>
                  <div className="relative h-32 overflow-hidden rounded-lg border border-border bg-muted sm:h-36">
                    <EventCoverImage src={imageUrl} framing={imageFraming} />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label>{t('admin.events.field.registrationUrl')}</Label>
            <Input type="url" {...register('registrationUrl')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('admin.cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              <Save /> {saving ? t('common.loading') : t('admin.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EventRow({ event, onChanged }) {
  const { t, pickLocalized } = useLanguage();

  const handleDelete = async () => {
    try {
      await deleteEvent(event.id);
      toast.success(t('admin.flash.deleted'));
      onChanged();
    } catch (err) {
      toast.error(err?.message || t('admin.flash.error'));
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-display text-lg font-semibold text-primary">
            {pickLocalized(event, 'title')}
          </p>
          <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" />
            {formatDate(event.date, 'MMM d, yyyy h:mm a')}
            {pickLocalized(event, 'location') && <span>· {pickLocalized(event, 'location')}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <EventEditor
            event={event}
            onSaved={onChanged}
            trigger={
              <Button variant="outline" size="sm"><Pencil /> {t('admin.edit')}</Button>
            }
          />
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                <Trash2 /> {t('admin.delete')}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('admin.confirmDelete')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('admin.confirmDeleteBody')}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('admin.cancel')}</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  {t('admin.delete')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminEvents() {
  const { t } = useLanguage();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = () => {
    setLoading(true);
    getAllEvents()
      .then(setEvents)
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
  }, []);

  return (
    <>
      <header className="mb-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-hero text-3xl font-semibold text-primary md:text-4xl">
            {t('admin.events.title')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('admin.events.subtitle')}</p>
        </div>
        <EventEditor
          onSaved={refresh}
          trigger={
            <Button size="lg"><Plus /> {t('admin.events.new')}</Button>
          }
        />
      </header>

      {loading ? (
        <LoadingSpinner size="lg" center />
      ) : events.length === 0 ? (
        <EmptyState icon={Calendar} title={t('admin.events.empty')} />
      ) : (
        <div className="space-y-4">
          {events.map((event) => (
            <EventRow key={event.id} event={event} onChanged={refresh} />
          ))}
        </div>
      )}
    </>
  );
}
