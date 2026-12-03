import { describe, expect, it } from 'vitest';
import { evaluateBookingAvailability } from '@/utils/availability';
import { createDemoStore } from '@/services/demoSeed';

describe('Venue Booking Availability & Conflict Rules', () => {
  const store = createDemoStore();
  const completeArea = store.venueAreas.find((a) => a.is_complete_venue)!;
  const hallArea = store.venueAreas.find((a) => a.code === 'HALL')!;
  const lawnArea = store.venueAreas.find((a) => a.code === 'LAWN')!;

  it('blocks individual areas when Complete Venue is already confirmed', () => {
    const existing = store.bookings[0]; // Complete Venue on upcomingSoon 16:00-23:30
    const res = evaluateBookingAvailability({
      eventDate: existing.event_date,
      startTime: '18:00:00',
      endTime: '22:00:00',
      selectedAreaIds: [lawnArea.id],
      allAreas: store.venueAreas,
      existingBookings: store.bookings,
      blockedDates: [],
      tentativeBlocksAvailability: true,
    });
    expect(res.is_available).toBe(false);
    expect(res.conflict_type).toBe('booking');
  });

  it('blocks Complete Venue when an individual area is already booked', () => {
    const existing = store.bookings[1]; // Main Hall + Dining on nextMonthDate 18:00-23:00
    const res = evaluateBookingAvailability({
      eventDate: existing.event_date,
      startTime: '17:00:00',
      endTime: '21:00:00',
      selectedAreaIds: [completeArea.id],
      allAreas: store.venueAreas,
      existingBookings: store.bookings,
      blockedDates: [],
      tentativeBlocksAvailability: true,
    });
    expect(res.is_available).toBe(false);
  });

  it('allows non-conflicting individual area on the same date & time', () => {
    const existing = store.bookings[1]; // Main Hall + Dining
    const res = evaluateBookingAvailability({
      eventDate: existing.event_date,
      startTime: '18:00:00',
      endTime: '23:00:00',
      selectedAreaIds: [lawnArea.id],
      allAreas: store.venueAreas,
      existingBookings: store.bookings,
      blockedDates: [],
      tentativeBlocksAvailability: true,
    });
    expect(res.is_available).toBe(true);
  });

  it('allows non-overlapping time slot on the same area and date', () => {
    const existing = store.bookings[1]; // 18:00-23:00
    const res = evaluateBookingAvailability({
      eventDate: existing.event_date,
      startTime: '09:00:00',
      endTime: '15:00:00',
      selectedAreaIds: [hallArea.id],
      allAreas: store.venueAreas,
      existingBookings: store.bookings,
      blockedDates: [],
      tentativeBlocksAvailability: true,
    });
    expect(res.is_available).toBe(true);
  });

  it('respects blocked dates', () => {
    const res = evaluateBookingAvailability({
      eventDate: '2026-12-25',
      startTime: '10:00:00',
      endTime: '14:00:00',
      selectedAreaIds: [hallArea.id],
      allAreas: store.venueAreas,
      existingBookings: [],
      blockedDates: [
        {
          id: 'bd-1',
          venue_area_id: completeArea.id,
          block_date: '2026-12-25',
          start_time: '00:00:00',
          end_time: '23:59:00',
          reason: 'Annual maintenance',
          created_at: new Date().toISOString(),
        },
      ],
      tentativeBlocksAvailability: true,
    });
    expect(res.is_available).toBe(false);
    expect(res.conflict_type).toBe('blocked_date');
  });
});
