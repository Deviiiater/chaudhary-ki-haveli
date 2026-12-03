import type {
  AvailabilityResult,
  BlockedDate,
  BookingStatus,
  BookingWithDetails,
  VenueArea,
} from '@/types/domain';

function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && endA > startB;
}

/**
 * Pure availability evaluator matching PostgreSQL `check_booking_availability` logic.
 * - Complete Venue conflicts with any individual area and vice versa.
 * - Confirmed always blocks; tentative & on_hold block when `tentativeBlocksAvailability` is true.
 * - Blocked dates also block overlapping slots.
 */
export function evaluateBookingAvailability(params: {
  eventDate: string;
  startTime: string;
  endTime: string;
  selectedAreaIds: string[];
  allAreas: VenueArea[];
  existingBookings: BookingWithDetails[];
  blockedDates: BlockedDate[];
  tentativeBlocksAvailability: boolean;
  excludeBookingId?: string;
}): AvailabilityResult {
  const {
    eventDate,
    startTime,
    endTime,
    selectedAreaIds,
    allAreas,
    existingBookings,
    blockedDates,
    tentativeBlocksAvailability,
    excludeBookingId,
  } = params;

  if (!eventDate || !startTime || !endTime || selectedAreaIds.length === 0) {
    return {
      is_available: true,
      conflict_type: null,
      conflict_reference: null,
      conflict_details: null,
    };
  }

  const includesComplete = allAreas.some(
    (a) => selectedAreaIds.includes(a.id) && a.is_complete_venue
  );

  // 1. Check blocked dates
  for (const blk of blockedDates) {
    if (blk.block_date !== eventDate) continue;
    if (!timesOverlap(blk.start_time, blk.end_time, startTime, endTime)) continue;
    const blockedArea = allAreas.find((a) => a.id === blk.venue_area_id);
    const areaConflicts =
      includesComplete ||
      Boolean(blockedArea?.is_complete_venue) ||
      selectedAreaIds.includes(blk.venue_area_id);

    if (areaConflicts) {
      return {
        is_available: false,
        conflict_type: 'blocked_date',
        conflict_reference: blockedArea?.name || 'Venue Area',
        conflict_details: `Blocked on ${blk.block_date} (${blk.reason})`,
      };
    }
  }

  // 2. Check existing bookings
  const blockingStatuses: BookingStatus[] = tentativeBlocksAvailability
    ? ['confirmed', 'tentative', 'on_hold']
    : ['confirmed'];

  for (const b of existingBookings) {
    if (excludeBookingId && b.id === excludeBookingId) continue;
    if (b.event_date !== eventDate) continue;
    if (!blockingStatuses.includes(b.status)) continue;
    if (!timesOverlap(b.start_time, b.end_time, startTime, endTime)) continue;

    const conflictingArea = b.venue_areas.find(
      (a) => includesComplete || a.is_complete_venue || selectedAreaIds.includes(a.id)
    );

    if (conflictingArea) {
      return {
        is_available: false,
        conflict_type: 'booking',
        conflict_reference: b.booking_number,
        conflict_details: `${b.booking_number} (${b.event_name} — ${conflictingArea.name}, ${b.start_time.slice(0, 5)}–${b.end_time.slice(0, 5)}, ${b.status})`,
      };
    }
  }

  return {
    is_available: true,
    conflict_type: null,
    conflict_reference: null,
    conflict_details: null,
  };
}
