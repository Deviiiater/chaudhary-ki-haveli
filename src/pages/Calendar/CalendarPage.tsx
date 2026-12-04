import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ban, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { blockedDateSchema, type BlockedDateInput } from '@/schemas/validation';
import { createBlockedDate, deleteBlockedDate } from '@/services/dataService';
import { formatDate, formatTime12, todayISO } from '@/utils/formatters';
import { canPerform } from '@/utils/permissions';
import { BookingStatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';

type CalendarView = 'day' | 'week' | 'month' | 'year';

export function CalendarPage() {
  const { user, isDemoMode } = useAuth();
  const { bookings, blockedDates, venueAreas, refresh } = useAppData();

  const [view, setView] = useState<CalendarView>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [blockOpen, setBlockOpen] = useState(false);

  const blockForm = useForm({
    resolver: zodResolver(blockedDateSchema),
    defaultValues: {
      venue_area_id: venueAreas[0]?.id || '',
      block_date: selectedDate,
      start_time: '00:00',
      end_time: '23:59',
      reason: 'Maintenance / Management Hold',
    },
  });

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();

  const monthDays = useMemo(() => {
    const first = new Date(year, month, 1);
    const startWeekday = first.getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ iso: null, day: null });
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [year, month]);

  const weekDays = useMemo(() => {
    const day = cursorDate.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const mon = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + diff);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    });
  }, [cursorDate]);

  const stepCursor = (dir: -1 | 1) => {
    if (view === 'day') {
      const dt = new Date(`${selectedDate}T00:00:00`);
      dt.setDate(dt.getDate() + dir);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      setSelectedDate(iso);
      setCursorDate(dt);
    } else if (view === 'week') {
      setCursorDate(new Date(year, month, cursorDate.getDate() + dir * 7));
    } else if (view === 'month') {
      setCursorDate(new Date(year, month + dir, 1));
    } else {
      setCursorDate(new Date(year + dir, month, 1));
    }
  };

  const selectedBookings = useMemo(
    () => bookings.filter((b) => b.event_date === selectedDate),
    [bookings, selectedDate]
  );

  const selectedBlocks = useMemo(
    () => blockedDates.filter((bd) => bd.block_date === selectedDate),
    [blockedDates, selectedDate]
  );

  const onCreateBlock = async (vals: BlockedDateInput) => {
    if (!user) return;
    try {
      await createBlockedDate(isDemoMode, user, {
        ...vals,
        start_time: vals.start_time.length === 5 ? `${vals.start_time}:00` : vals.start_time,
        end_time: vals.end_time.length === 5 ? `${vals.end_time}:00` : vals.end_time,
      });
      await refresh();
      toast.success('Date blocked');
      setBlockOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to block date');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Booking Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Daily, weekly, monthly & yearly venue availability schedule
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-card p-1">
            {(['day', 'week', 'month', 'year'] as CalendarView[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                  view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {canPerform(user?.role, 'manage_settings') && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                blockForm.reset({
                  venue_area_id: venueAreas[0]?.id || '',
                  block_date: selectedDate,
                  start_time: '00:00',
                  end_time: '23:59',
                  reason: 'Maintenance / Management Hold',
                });
                setBlockOpen(true);
              }}
            >
              <Ban className="h-4 w-4" /> Block Date
            </Button>
          )}

          <Link to={`/bookings/new?date=${selectedDate}`}>
            <Button size="sm">
              <Plus className="h-4 w-4" /> Book {formatDate(selectedDate)}
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>
              {view === 'year'
                ? `${year}`
                : view === 'day'
                ? formatDate(selectedDate)
                : cursorDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </CardTitle>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" onClick={() => stepCursor(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const t = new Date();
                  setCursorDate(t);
                  setSelectedDate(todayISO());
                }}
              >
                Today
              </Button>
              <Button variant="outline" size="icon" onClick={() => stepCursor(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            {view === 'month' && (
              <div>
                <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted-foreground pb-2">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {monthDays.map((cell, idx) => {
                    if (!cell.iso) return <div key={`empty-${idx}`} className="h-14 rounded-lg bg-muted/20 sm:h-20" />;
                    const dayBookings = bookings.filter((b) => b.event_date === cell.iso);
                    const dayBlocked = blockedDates.filter((bd) => bd.block_date === cell.iso);
                    const isSelected = cell.iso === selectedDate;
                    return (
                      <button
                        key={cell.iso}
                        onClick={() => setSelectedDate(cell.iso!)}
                        className={`flex h-14 flex-col items-start justify-between rounded-lg border p-1 text-left transition-colors sm:h-20 sm:p-1.5 ${
                          isSelected ? 'border-primary ring-2 ring-primary/30 bg-primary/5' : 'bg-white hover:bg-muted/40'
                        }`}
                      >
                        <span className="text-[11px] font-semibold sm:text-xs">{cell.day}</span>
                        {/* Mobile compact dots */}
                        <div className="flex flex-wrap gap-0.5 sm:hidden">
                          {dayBlocked.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />}
                          {dayBookings.slice(0, 3).map((b) => (
                            <span
                              key={b.id}
                              className={`h-1.5 w-1.5 rounded-full ${
                                b.status === 'confirmed'
                                  ? 'bg-emerald-600'
                                  : b.status === 'cancelled'
                                  ? 'bg-red-500'
                                  : 'bg-amber-500'
                              }`}
                            />
                          ))}
                        </div>
                        {/* Desktop event pills */}
                        <div className="hidden w-full space-y-0.5 overflow-hidden sm:block">
                          {dayBlocked.length > 0 && (
                            <div className="truncate rounded bg-rose-100 px-1 text-[10px] font-medium text-rose-800">
                              Blocked
                            </div>
                          )}
                          {dayBookings.slice(0, 2).map((b) => (
                            <div
                              key={b.id}
                              className={`truncate rounded px-1 text-[10px] font-medium ${
                                b.status === 'confirmed'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : b.status === 'cancelled'
                                  ? 'bg-red-100 text-red-800 line-through'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {b.event_name}
                            </div>
                          ))}
                          {dayBookings.length > 2 && (
                            <div className="text-[10px] text-muted-foreground">
                              +{dayBookings.length - 2} more
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {view === 'week' && (
              <div className="space-y-2">
                {weekDays.map((iso) => {
                  const dayBookings = bookings.filter((b) => b.event_date === iso);
                  return (
                    <div
                      key={iso}
                      onClick={() => setSelectedDate(iso)}
                      className={`cursor-pointer rounded-lg border p-3 ${
                        selectedDate === iso ? 'border-primary bg-primary/5' : 'bg-white'
                      }`}
                    >
                      <p className="text-sm font-semibold">{formatDate(iso)}</p>
                      {dayBookings.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No bookings</p>
                      ) : (
                        <div className="mt-1 space-y-1">
                          {dayBookings.map((b) => (
                            <div key={b.id} className="flex items-center justify-between text-xs">
                              <span>
                                {b.booking_number} — {b.event_name} ({formatTime12(b.start_time)}–{formatTime12(b.end_time)})
                              </span>
                              <BookingStatusBadge status={b.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {view === 'day' && (
              <div className="space-y-3">
                {selectedBookings.length === 0 && selectedBlocks.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No bookings or blocks for {formatDate(selectedDate)}.
                  </p>
                ) : (
                  selectedBookings.map((b) => (
                    <Link
                      key={b.id}
                      to={`/bookings/${b.id}`}
                      className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/40"
                    >
                      <div>
                        <p className="font-semibold">
                          {b.booking_number} — {b.event_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatTime12(b.start_time)} – {formatTime12(b.end_time)} •{' '}
                          {b.venue_areas.map((a) => a.name).join(', ')}
                        </p>
                      </div>
                      <BookingStatusBadge status={b.status} />
                    </Link>
                  ))
                )}
              </div>
            )}

            {view === 'year' && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Array.from({ length: 12 }, (_, mIdx) => {
                  const prefix = `${year}-${String(mIdx + 1).padStart(2, '0')}`;
                  const count = bookings.filter(
                    (b) => b.event_date.startsWith(prefix) && b.status !== 'cancelled'
                  ).length;
                  const label = new Date(year, mIdx, 1).toLocaleDateString('en-IN', { month: 'long' });
                  return (
                    <button
                      key={prefix}
                      onClick={() => {
                        setCursorDate(new Date(year, mIdx, 1));
                        setView('month');
                      }}
                      className="rounded-lg border bg-white p-3 text-left hover:bg-muted/40"
                    >
                      <p className="font-semibold">{label}</p>
                      <p className="text-xs text-muted-foreground">{count} active booking(s)</p>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Selected Date Inspector */}
        <Card>
          <CardHeader>
            <CardTitle>{formatDate(selectedDate)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {selectedBlocks.map((bd) => (
              <div key={bd.id} className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs">
                <div>
                  <p className="font-semibold text-rose-900">Blocked: {bd.venue_area_name}</p>
                  <p className="text-rose-800">{bd.reason}</p>
                </div>
                {canPerform(user?.role, 'manage_settings') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      await deleteBlockedDate(isDemoMode, bd.id);
                      await refresh();
                      toast.success('Block removed');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                )}
              </div>
            ))}

            {selectedBookings.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bookings on this date.</p>
            ) : (
              selectedBookings.map((b) => (
                <Link
                  key={b.id}
                  to={`/bookings/${b.id}`}
                  className="block rounded-lg border p-3 hover:bg-muted/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{b.booking_number}</span>
                    <BookingStatusBadge status={b.status} />
                  </div>
                  <p className="mt-1 text-sm">{b.event_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {b.customer?.full_name} • {b.venue_areas.map((a) => a.name).join(', ')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatTime12(b.start_time)} – {formatTime12(b.end_time)}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Block Date Dialog */}
      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Block Venue Date</DialogTitle>
          </DialogHeader>
          <form onSubmit={blockForm.handleSubmit(onCreateBlock)} className="space-y-3">
            <div>
              <Label>Venue Area *</Label>
              <Select {...blockForm.register('venue_area_id')}>
                {venueAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Date *</Label>
              <Input type="date" {...blockForm.register('block_date')} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Start Time</Label>
                <Input type="time" {...blockForm.register('start_time')} />
              </div>
              <div>
                <Label>End Time</Label>
                <Input type="time" {...blockForm.register('end_time')} />
              </div>
            </div>
            <div>
              <Label>Reason *</Label>
              <Input {...blockForm.register('reason')} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setBlockOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Block Date</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
