import { documentedMockBackend } from "../documentedMockBackend";
import usersData from "../../data/users.json";
import { buildDocumentedBookingView } from "../documentedBookingView";
import {
  getMockActor,
  mockNumericUserId,
  registeredMockUsers,
} from "./runtime";

export async function fetchMockMyBookingsView() {
  const actor = getMockActor();
  const rawBookings = await documentedMockBackend.listMyBookings(actor);
  const documentedViews = await Promise.all(
    rawBookings.map(async (booking) => {
      const [items, tickets] = await Promise.all([
        documentedMockBackend.listBookingItems(actor, booking.id).catch(() => []),
        documentedMockBackend.listTicketsByBooking(actor, booking.id).catch(() => []),
      ]);
      return buildDocumentedBookingView(booking, items, tickets, {
        mock: true,
        viewer: actor.user,
      });
    }),
  );
  return [...documentedViews];
}

function fetchAllDocumentedMockBookingsView() {
  const allUsers = [...usersData, ...registeredMockUsers];
  const rawBookings = documentedMockBackend.listAllBookingsInternal();
  return rawBookings.map((booking) => {
    const owner = allUsers.find(
      (user) => Number(mockNumericUserId(user.id)) === Number(booking.userId),
    );
    const items = documentedMockBackend.getBookingItemsInternal(booking.id);
    const tickets = documentedMockBackend.getTicketsByBookingInternal(booking.id);
    return buildDocumentedBookingView(booking, items, tickets, {
      mock: true,
      viewer: owner || null,
    });
  });
}

export {
  fetchAllDocumentedMockBookingsView,
};
