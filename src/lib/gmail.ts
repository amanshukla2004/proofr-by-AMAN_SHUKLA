// Sending = opening the user's own Gmail with everything filled in. We never send anything ourselves.
// TEST MODE (locked on for the assignment): the email goes to the user, and the subject names the founder.

export const TEST_MODE = true;

export interface Outgoing { to: string; subject: string; body: string }

export function prepare(founderName: string, founderEmail: string | null, userEmail: string, subject: string, body: string): Outgoing {
  if (TEST_MODE) {
    return {
      to: userEmail,
      subject: `[TEST → ${founderName}${founderEmail ? ` <${founderEmail}>` : ""}] ${subject}`,
      body,
    };
  }
  return { to: founderEmail ?? "", subject, body };
}

export function gmailComposeUrl(o: Outgoing, account?: string) {
  const q = new URLSearchParams({ view: "cm", fs: "1", to: o.to, su: o.subject, body: o.body });
  if (account) q.set("authuser", account);
  return `https://mail.google.com/mail/?${q.toString()}`;
}

export const mailtoUrl = (o: Outgoing) =>
  `mailto:${encodeURIComponent(o.to)}?subject=${encodeURIComponent(o.subject)}&body=${encodeURIComponent(o.body)}`;

/** Gmail search for messages from this founder, to check for a reply without any Gmail integration. */
export const gmailReplySearchUrl = (email: string, account?: string) =>
  `https://mail.google.com/mail/${account ? `?authuser=${encodeURIComponent(account)}` : "u/0/"}#search/${encodeURIComponent(`from:${email}`)}`;

export const tooLongForLink = (o: Outgoing) => gmailComposeUrl(o).length > 7500;
