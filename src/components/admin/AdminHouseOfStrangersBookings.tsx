import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, LoaderCircle, RefreshCw, Search } from 'lucide-react';
import { HOUSE_OF_STRANGERS_EVENT_CONDITIONS } from '../../data/houseOfStrangers';

interface HouseOfStrangersBooking {
  id: string;
  guestName: string;
  guestEmail: string;
  passId: string;
  passName: string;
  quantity: number;
  guestCount: number;
  amountPaise: number;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  providerMode: 'live' | 'test';
  orderReference: string;
  paymentId: string | null;
  createdAt: string;
  checkedInAt: string | null;
  confirmationEmailSentAt: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isBooking(value: unknown): value is HouseOfStrangersBooking {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' &&
    typeof value.guestName === 'string' &&
    typeof value.guestEmail === 'string' &&
    typeof value.passId === 'string' &&
    typeof value.passName === 'string' &&
    Number.isSafeInteger(value.quantity) &&
    Number.isSafeInteger(value.guestCount) &&
    Number.isSafeInteger(value.amountPaise) &&
    (value.paymentStatus === 'pending' || value.paymentStatus === 'paid' ||
      value.paymentStatus === 'failed' || value.paymentStatus === 'refunded') &&
    (value.providerMode === 'live' || value.providerMode === 'test') &&
    typeof value.orderReference === 'string' &&
    (typeof value.paymentId === 'string' || value.paymentId === null) &&
    typeof value.createdAt === 'string' &&
    (typeof value.checkedInAt === 'string' || value.checkedInAt === null) &&
    (typeof value.confirmationEmailSentAt === 'string' || value.confirmationEmailSentAt === null);
}

function formatAmount(amountPaise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amountPaise / 100);
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

function responseMessage(value: unknown, fallback: string): string {
  return isRecord(value) && typeof value.message === 'string' ? value.message : fallback;
}

export function AdminHouseOfStrangersBookings({ canCheckIn }: { canCheckIn: boolean }) {
  const [bookings, setBookings] = useState<HouseOfStrangersBooking[]>([]);
  const [bookingId, setBookingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [checkingInId, setCheckingInId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadBookings = useCallback(async (lookupId?: string): Promise<boolean> => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const query = lookupId ? `?bookingId=${encodeURIComponent(lookupId)}` : '';
      const response = await fetch(`/api/admin/houseofstrangers/bookings${query}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(payload, 'Bookings could not be loaded.'));
      if (!isRecord(payload) || !Array.isArray(payload.bookings) || !payload.bookings.every(isBooking)) {
        throw new Error('Booking data returned by the server is invalid.');
      }
      setBookings(payload.bookings);
      if (lookupId && payload.bookings.length === 0) setNotice('No booking was found with that ID.');
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Bookings could not be loaded.');
      setBookings([]);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const submitLookup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const lookupId = bookingId.trim();
    void loadBookings(lookupId || undefined);
  };

  const checkIn = async (booking: HouseOfStrangersBooking) => {
    if (!window.confirm(`Mark booking ${booking.id} as checked in? This action cannot be undone.`)) return;
    setCheckingInId(booking.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/admin/houseofstrangers/bookings/check-in', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId: booking.id }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(payload, 'Booking could not be checked in.'));
      if (await loadBookings(bookingId.trim() || undefined)) {
        setNotice(`Booking ${booking.id} has been checked in.`);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Booking could not be checked in.');
    } finally {
      setCheckingInId('');
    }
  };

  return (
    <section className="admin-settings-panel rounded-2xl border border-[#304135] bg-[#19241D] p-5 text-[#ECF3EE] sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">House of Strangers bookings &amp; check-in</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-[#A9B8AD]">
            Search by the booking ID sent after verified payment, or review the latest 100 bookings.
            The booking ID is the entry credential; staff can verify and check it in here. QR scanning is not currently supported.
          </p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-5 text-[#DCE8DD]" aria-label="House of Strangers event conditions">
            {HOUSE_OF_STRANGERS_EVENT_CONDITIONS.map((condition) => <li key={condition}>{condition}</li>)}
          </ul>
        </div>
        <button
          type="button"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#47594C] px-3 text-xs font-semibold text-[#C8D8CA] hover:bg-white/5 disabled:opacity-50"
          onClick={() => void loadBookings(bookingId.trim() || undefined)}
          disabled={loading}
        >
          {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
          Refresh
        </button>
      </div>

      <form className="mb-4 flex flex-wrap gap-2" onSubmit={submitLookup}>
        <label className="sr-only" htmlFor="hos-booking-lookup">Search House of Strangers booking ID</label>
        <input
          id="hos-booking-lookup"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#33453A] bg-[#101913] px-3.5 py-2.5 text-sm text-[#EAF1EB] outline-none placeholder:text-[#76867B] focus:border-[#67D8B7] focus:ring-2 focus:ring-[#67D8B7]/15"
          value={bookingId}
          onChange={(event) => setBookingId(event.target.value)}
          placeholder="Paste booking ID"
          autoComplete="off"
        />
        <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#286D3B] px-4 text-xs font-semibold text-white hover:bg-[#347E49]">
          <Search className="h-4 w-4" aria-hidden="true" />
          Find booking
        </button>
        {!canCheckIn && <span className="self-center text-xs text-[#A9B8AD]">View only</span>}
      </form>

      {error && <p role="alert" className="mb-4 rounded-xl border border-rose-300/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-100">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-300/30 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-100">{notice}</p>}
      {loading && <p className="py-5 text-center text-xs text-[#A9B8AD]">Loading bookings…</p>}
      {!loading && !bookings.length && !notice && <p className="py-5 text-center text-xs text-[#A9B8AD]">No House of Strangers bookings found.</p>}

      {!loading && bookings.length > 0 && <div className="overflow-x-auto rounded-xl border border-[#304135]">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="bg-[#131D16] text-[10px] uppercase tracking-wide text-[#A9B8AD]">
            <tr>
              <th scope="col" className="px-3 py-3">Guest</th>
              <th scope="col" className="px-3 py-3">Pass / guests</th>
              <th scope="col" className="px-3 py-3">Amount</th>
              <th scope="col" className="px-3 py-3">Payment</th>
              <th scope="col" className="px-3 py-3">Booking ID / order</th>
              <th scope="col" className="px-3 py-3">Confirmation / check-in</th>
              {canCheckIn && <th scope="col" className="px-3 py-3">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#304135]">
            {bookings.map((booking) => {
              const eligibleForEntry = booking.paymentStatus === 'paid' &&
                booking.providerMode === 'live' && !booking.checkedInAt;
              return <tr key={booking.id} className="align-top text-[#DCE8DD]">
                <td className="px-3 py-3">
                  <p className="font-semibold">{booking.guestName}</p>
                  <p className="mt-1 break-all text-[10px] text-[#A9B8AD]">{booking.guestEmail}</p>
                </td>
                <td className="px-3 py-3">
                  <p>{booking.passName}</p>
                  <p className="mt-1 text-[10px] text-[#A9B8AD]">{booking.quantity} pass(es) · {booking.guestCount} guest(s)</p>
                </td>
                <td className="px-3 py-3 whitespace-nowrap">{formatAmount(booking.amountPaise)}</td>
                <td className="px-3 py-3">
                  <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${booking.paymentStatus === 'paid'
                    ? 'bg-emerald-400/15 text-emerald-200'
                    : booking.paymentStatus === 'refunded'
                      ? 'bg-rose-400/15 text-rose-200'
                      : 'bg-amber-300/15 text-amber-100'}`}>
                    {booking.paymentStatus}
                  </span>
                  <p className="mt-1 text-[10px] text-[#A9B8AD]">{booking.providerMode === 'live' ? 'Cashfree Production' : 'Cashfree Sandbox'}</p>
                  {booking.paymentId && <p className="mt-1 break-all text-[10px] text-[#91A195]">Payment: {booking.paymentId}</p>}
                </td>
                <td className="px-3 py-3">
                  <p className="break-all font-mono text-[10px]">{booking.id}</p>
                  <p className="mt-1 break-all text-[10px] text-[#91A195]">Order: {booking.orderReference}</p>
                </td>
                <td className="px-3 py-3 text-[10px]">
                  <p>{booking.confirmationEmailSentAt ? `Email provider accepted · ${formatDate(booking.confirmationEmailSentAt)}` : 'Confirmation not recorded'}</p>
                  <p className="mt-1">{booking.checkedInAt ? `Checked in · ${formatDate(booking.checkedInAt)}` : 'Not checked in'}</p>
                  <p className="mt-1 text-[#91A195]">Booked · {formatDate(booking.createdAt)}</p>
                </td>
                {canCheckIn && <td className="px-3 py-3">
                  {eligibleForEntry
                    ? <button
                      type="button"
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-300/30 px-3 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-900/30 disabled:opacity-50"
                      onClick={() => void checkIn(booking)}
                      disabled={Boolean(checkingInId)}
                    >
                      {checkingInId === booking.id
                        ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      Check in
                    </button>
                    : <span className="text-[10px] text-[#91A195]">{booking.paymentStatus === 'refunded' ? 'Refunded — no entry' : booking.checkedInAt ? 'Already checked in' : 'Not eligible'}</span>}
                </td>}
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
      {!loading && bookings.length === 100 && !bookingId.trim() && <p className="mt-3 text-[10px] text-[#91A195]">Showing the latest 100 bookings. Search by booking ID to find an older booking.</p>}
      {!canCheckIn && <p className="mt-3 text-[10px] text-[#91A195]">Ask the Primary Owner to grant House of Strangers Edit access to enable check-in.</p>}
    </section>
  );
}
