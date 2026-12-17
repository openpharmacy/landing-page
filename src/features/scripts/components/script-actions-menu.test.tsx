import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HiddenScreensProvider } from "@/providers/hidden-screens";

import type {
  MedicationScript,
  ScriptDetails,
  TokenOnlyScript,
} from "../model/script";
import { ScriptCard } from "./script-card";
import { ScriptDetail } from "./script-detail";

const push = vi.fn();
const refresh = vi.fn();
const prefetch = vi.fn();
let searchParams = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh, prefetch }),
  useSearchParams: () => searchParams,
}));

const script: MedicationScript = {
  kind: "medication",
  id: "0123456789abcdef",
  token: "21KR32J3Y51XKM1XK7",
  status: "active",
  secure: false,
  addedOn: "2026-11-06",
  hidden: false,
  canHide: false,
  canDelete: true,
  patient: "Ann Lee",
  name: "Norfloxacin 400mg",
  form: "400mg tablet",
  detail: "400mg tablet • 5 repeats left",
  tags: [],
  canShowQr: true,
};
const fromAsl: MedicationScript = {
  ...script,
  id: "fedcba9876543210",
  token: "3R34GTPXTTQ35BBBV7-1",
  secure: true,
  canHide: true,
  canDelete: false,
};
const cancelled: TokenOnlyScript = {
  kind: "token",
  id: "00112233445566aa",
  token: "21KR32PXTYXH9N3QG8",
  status: "cancelled",
  secure: false,
  addedOn: "2026-11-06",
  hidden: false,
  canHide: false,
  canDelete: true,
  patient: "Ann Lee",
};
const details: ScriptDetails = {
  form: "Tablet",
  suppliesLeft: "6 supplies",
  quantity: "14 tablets",
  strength: "400mg",
  route: "—",
  prescriber: "Darlene Crawford",
  clinic: null,
  issueDate: "2026-03-19",
  expiryDate: "2027-03-19",
  doctorNotes: null,
  personalNotes: null,
};

type CardProps = Partial<Parameters<typeof ScriptCard>[0]> & {
  hiddenScreens?: boolean;
};
function card({ hiddenScreens = false, ...props }: CardProps = {}) {
  const handlers = {
    onSetHidden: vi.fn(),
    onSetArchived: vi.fn(),
    onDelete: vi.fn(async () => {}),
  };
  render(
    <Screens on={hiddenScreens}>
      <ScriptCard
        script={script}
        hidden={false}
        archived={false}
        {...handlers}
        {...props}
      />
    </Screens>,
  );
  return { ...handlers, ...props };
}
const Screens = ({ on, children }: { on: boolean; children: ReactNode }) => (
  <HiddenScreensProvider value={on}>{children}</HiddenScreensProvider>
);

const openMenu = () =>
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
const items = () =>
  screen.getAllByRole("menuitem").map((item) => item.textContent);
const item = (name: string) => screen.getByRole("menuitem", { name });
const dialog = () => screen.getByRole("dialog");

const fetchMock = vi.fn();
const answer = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
  prefetch.mockClear();
  fetchMock.mockReset();
  localStorage.clear();
  searchParams = new URLSearchParams();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("the actions menu", () => {
  it("offers Schedule only with the hidden screens, as a link to the scheduler", () => {
    card();
    openMenu();
    expect(items()).toEqual(["View QR-Code", "Archive", "Share", "Delete"]);
    expect(screen.queryByRole("link", { name: "Schedule" })).toBeNull();
  });

  it("links Schedule to the scheduler with the script's id", () => {
    card({ hiddenScreens: true });
    const href = "/scheduler/add?script=0123456789abcdef";
    expect(screen.getByRole("link", { name: "Schedule" })).toHaveAttribute(
      "href",
      href,
    );
    openMenu();
    expect(items()[0]).toBe("Schedule");
    expect(item("Schedule")).toHaveAttribute("href", href);
  });

  it("turns Hide into Unhide and Archive into Unarchive", () => {
    card({ script: fromAsl, hidden: true, archived: true });
    openMenu();
    expect(items()).toEqual([
      "View QR-Code",
      "Unhide",
      "Unarchive",
      "Share",
      "Delete",
    ]);
  });

  it("offers Hide only for ASL scripts, and says why Delete is not available", () => {
    card();
    openMenu();
    expect(screen.queryByRole("menuitem", { name: "Hide" })).toBeNull();
    expect(screen.queryByTitle(/can be hidden/)).toBeNull();
    expect(item("Delete")).toBeEnabled();
    cleanup();

    card({ script: fromAsl });
    openMenu();
    expect(item("Hide")).toBeEnabled();
    expect(item("Delete")).toBeDisabled();
    expect(item("Delete").parentElement?.title).toMatch(/can’t be deleted/);
  });

  it("offers a script without medication data Archive and Delete, and Hide from the ASL", () => {
    card({ script: cancelled, hiddenScreens: true });
    openMenu();
    expect(items()).toEqual(["Archive", "Delete"]);
    expect(screen.queryByRole("link", { name: "Schedule" })).toBeNull();
    cleanup();

    card({
      script: { ...cancelled, secure: true, canHide: true, canDelete: false },
    });
    openMenu();
    expect(items()).toEqual(["Hide", "Archive"]);
  });

  it("archives and unarchives through the caller", () => {
    const { onSetArchived } = card();
    openMenu();
    fireEvent.click(item("Archive"));
    expect(onSetArchived).toHaveBeenCalledWith(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("the phone sheet", () => {
  it("slides up over a light scrim, rounded at the top only", () => {
    card();
    openMenu();
    const menu = screen.getByRole("menu");
    expect(menu).toHaveClass(
      "max-lg:motion-safe:animate-sheet-in",
      "rounded-t-card",
      "lg:rounded-b-card",
    );
    expect(menu).not.toHaveClass("rounded-card");
    expect(menu.previousElementSibling).toHaveClass(
      "bg-scrim",
      "animate-page-fade",
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

const QR = { size: 1, path: "M0 0h1v1h-1z" };
const qrDialog = () =>
  screen.queryByRole("dialog", { name: "QR Code for Digital Prescription" });

describe("View QR-Code", () => {
  it("opens the script's detail page from the list, with its QR code", () => {
    card();
    openMenu();
    fireEvent.click(item("View QR-Code"));
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(
      "/scripts/detail?id=0123456789abcdef&qr=1",
    );
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("is left out, with Share, for a paper script or one that is not active", () => {
    card({ script: { ...script, canShowQr: false } });
    openMenu();
    expect(items()).toEqual(["Archive", "Delete"]);
    cleanup();

    card({ script: { ...fromAsl, canShowQr: undefined } });
    openMenu();
    expect(items()).toEqual(["Hide", "Archive", "Delete"]);
  });

  it("closes the phone sheet on a tap of the dimmed page, without opening the card", () => {
    card();
    openMenu();
    const dimmed = screen.getByRole("menu").previousElementSibling as Element;
    fireEvent.pointerDown(dimmed);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.click(dimmed);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it("does not open the detail page for the second click of a double click", () => {
    const { onSetArchived } = card();
    openMenu();
    fireEvent.click(item("Archive"), { detail: 1 });
    fireEvent.click(screen.getByRole("heading", { level: 3 }), { detail: 2 });
    expect(onSetArchived).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("heading", { level: 3 }), { detail: 1 });
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("loads the detail page ahead once the card is pointed at or focused", () => {
    card();
    expect(prefetch).not.toHaveBeenCalled();
    const target = screen
      .getByRole("heading", { level: 3 })
      .closest('[role="button"]') as Element;
    fireEvent.pointerEnter(target);
    expect(prefetch).toHaveBeenCalledWith(
      "/scripts/detail?id=0123456789abcdef",
    );
    fireEvent.focus(target);
    expect(prefetch).toHaveBeenCalledTimes(2);
    expect(push).not.toHaveBeenCalled();
  });

  it("opens the large QR code in a dialog on the detail page", () => {
    render(<ScriptDetail script={script} details={details} qr={QR} />);
    expect(qrDialog()).toBeNull();
    openMenu();
    fireEvent.click(item("View QR-Code"));
    const dialog = qrDialog() as HTMLElement;
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      within(dialog).getByRole("heading", { name: "Norfloxacin 400mg" }),
    ).toBeInTheDocument();
    const code = within(dialog).getByRole("img", {
      name: "Digital prescription QR code",
    });
    expect(code).toHaveAttribute("viewBox", "-4 -4 9 9");
    expect(dialog).toHaveTextContent("Token: 21KR32J3Y51XKM1XK7");
    expect(
      within(dialog).getAllByRole("button", { name: "Close" })[1],
    ).toHaveFocus();
    expect(push).not.toHaveBeenCalled();
  });

  it("closes with Escape, the X and a click on the dimmed page, not a double click", () => {
    render(<ScriptDetail script={script} details={details} qr={QR} />);
    const open = () => {
      openMenu();
      fireEvent.click(item("View QR-Code"));
    };
    open();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(qrDialog()).toBeNull();

    const closers = () =>
      within(qrDialog() as HTMLElement).getAllByRole("button", {
        name: "Close",
      });
    open();
    fireEvent.click(closers()[0], { detail: 2 });
    expect(qrDialog()).not.toBeNull();
    fireEvent.click(closers()[0], { detail: 1 });
    expect(qrDialog()).toBeNull();

    open();
    fireEvent.click(closers()[1]);
    expect(qrDialog()).toBeNull();
  });

  it("opens at once from My Scripts (?qr=1), then drops ?qr=1 from the address", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const replaceState = vi.spyOn(window.history, "replaceState");
    try {
      window.history.pushState(null, "", "/scripts/detail?id=x&qr=1");
      searchParams = new URLSearchParams("id=x&qr=1");
      render(<ScriptDetail script={script} details={details} qr={QR} />);
      expect(qrDialog()).not.toBeNull();
      act(() => vi.runAllTimers());
      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(String(replaceState.mock.calls[0][2])).toMatch(
        /\/scripts\/detail\?id=x$/,
      );
      expect(window.location.search).toBe("?id=x");
    } finally {
      replaceState.mockRestore();
      vi.useRealTimers();
      window.history.replaceState(null, "", "/");
    }
  });

  it("does not open from ?qr=1 for a script that may not show its QR code", () => {
    searchParams = new URLSearchParams("id=x&qr=1");
    render(
      <ScriptDetail
        script={{ ...script, canShowQr: false }}
        details={details}
      />,
    );
    expect(qrDialog()).toBeNull();
    expect(
      screen.queryByRole("img", { name: "Digital prescription QR code" }),
    ).toBeNull();
    expect(screen.getByText("Token: 21KR32J3Y51XKM1XK7")).toBeInTheDocument();
    expect(screen.queryByText("QR Code for Digital Prescription")).toBeNull();
    openMenu();
    expect(items()).toEqual(["Archive", "Delete"]);
  });

  it("shows the QR code on the page for an active eScript", () => {
    render(<ScriptDetail script={script} details={details} qr={QR} />);
    expect(
      screen.getByRole("img", { name: "Digital prescription QR code" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Token: 21KR32J3Y51XKM1XK7")).toBeInTheDocument();
  });
});

describe("Hide and Unhide", () => {
  it("asks first, with Don't show this again unticked", () => {
    const { onSetHidden } = card({ script: fromAsl });
    openMenu();
    fireEvent.click(item("Hide"));
    expect(dialog()).toHaveAccessibleName(
      "Hide script from healthcare providers?",
    );
    expect(screen.getByLabelText("Don’t show this again")).not.toBeChecked();
    fireEvent.click(within(dialog()).getByRole("button", { name: "Hide" }));
    expect(onSetHidden).toHaveBeenCalledWith(true);
    expect(screen.queryByRole("dialog")).toBeNull();

    openMenu();
    fireEvent.click(item("Hide"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("skips the question once Don't show this again was ticked", () => {
    const { onSetHidden } = card({ script: fromAsl });
    openMenu();
    fireEvent.click(item("Hide"));
    fireEvent.click(screen.getByLabelText("Don’t show this again"));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Hide" }));
    openMenu();
    fireEvent.click(item("Hide"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onSetHidden).toHaveBeenCalledTimes(2);
  });

  it("always asks before showing a script again", () => {
    localStorage.setItem("op_hide_confirm_skip", "1");
    const { onSetHidden } = card({ script: fromAsl, hidden: true });
    openMenu();
    fireEvent.click(item("Unhide"));
    expect(dialog()).toHaveAccessibleName(
      "Show script to healthcare providers?",
    );
    expect(screen.queryByLabelText("Don’t show this again")).toBeNull();
    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    expect(onSetHidden).not.toHaveBeenCalled();
    openMenu();
    fireEvent.click(item("Unhide"));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Unhide" }));
    expect(onSetHidden).toHaveBeenCalledWith(false);
  });
});

describe("Delete", () => {
  it("asks first; Cancel deletes nothing", () => {
    const { onDelete } = card();
    openMenu();
    fireEvent.click(item("Delete"));
    expect(dialog()).toHaveAccessibleName("Delete script?");
    expect(dialog()).toHaveTextContent(
      "This removes the script from your list. This can’t be undone.",
    );
    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("stays open and busy while deleting, then shows a failure in the dialog", async () => {
    let fail: (error: Error) => void = () => {};
    const onDelete = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );
    card({ onDelete });
    openMenu();
    fireEvent.click(item("Delete"));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Delete" }));
    const busy = within(dialog()).getByRole("button", { name: "Deleting…" });
    expect(busy).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(
      within(dialog()).getAllByRole("button", { name: "Close" })[0],
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () => fail(new Error("Script not Found")));
    expect(within(dialog()).getByRole("alert")).toHaveTextContent(
      "Script not Found",
    );
    expect(
      within(dialog()).getByRole("button", { name: "Delete" }),
    ).toBeEnabled();
  });

  it("closes once the list after the delete is in", async () => {
    const { onDelete } = card();
    openMenu();
    fireEvent.click(item("Delete"));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("on the detail page, deletes and goes back to My Scripts", async () => {
    answer(200, { ok: true });
    render(<ScriptDetail script={script} details={details} qr={QR} />);
    openMenu();
    fireEvent.click(item("Delete"));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/scripts"));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/scripts/delete");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      id: script.id,
    });
    expect(refresh).toHaveBeenCalled();
  });
});

const MESSAGE = [
  "Patient: AL",
  "Medication: Norfloxacin 400mg",
  "Token URL: https://ausscripts.erx.com.au/scripts/21KR32J3Y51XKM1XK7",
  "Stay healthy, OpenPharmacy.",
].join("\n\n");

describe("Share", () => {
  it("shares the patient's initials, the medication and the token's link", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", {
      value: share,
      configurable: true,
    });
    card();
    openMenu();
    fireEvent.click(item("Share"));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share).toHaveBeenCalledWith({
      title: "Norfloxacin 400mg",
      text: MESSAGE,
    });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shares the same message from the detail page", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", {
      value: share,
      configurable: true,
    });
    render(
      <ScriptDetail
        script={{ ...fromAsl, patient: "Sylvester Stallone" }}
        details={details}
        qr={QR}
      />,
    );
    openMenu();
    fireEvent.click(item("Share"));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share).toHaveBeenCalledWith({
      title: "Norfloxacin 400mg",
      text: [
        "Patient: SS",
        "Medication: Norfloxacin 400mg",
        "Token URL: https://ausscripts.erx.com.au/scripts/3R34GTPXTTQ35BBBV7-1",
        "Stay healthy, OpenPharmacy.",
      ].join("\n\n"),
    });
  });

  it("copies the message where the device cannot share, and says so until the next action", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      card();
      openMenu();
      fireEvent.click(item("Share"));
      await act(async () => {});
      expect(screen.getByRole("status")).toHaveTextContent("Message copied");
      act(() => vi.advanceTimersByTime(10_000));
      expect(screen.getByRole("status")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
    expect(writeText).toHaveBeenCalledWith(MESSAGE);
  });

  it("says so when the message cannot be copied either", async () => {
    card();
    openMenu();
    fireEvent.click(item("Share"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not copy the message",
    );
  });

  it("does nothing more when the user closes the share sheet", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("Share canceled", "AbortError");
    });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", {
      value: share,
      configurable: true,
    });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    card();
    openMenu();
    fireEvent.click(item("Share"));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe("Archive on the detail page", () => {
  it("archives, says where the script went, and can bring it back", async () => {
    answer(200, { ok: true });
    render(<ScriptDetail script={script} details={details} qr={QR} />);
    openMenu();
    fireEvent.click(item("Archive"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Archived. You’ll find it under Filters › Archived in My Scripts.",
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      id: script.id,
      archived: true,
    });
    openMenu();
    expect(item("Unarchive")).toBeInTheDocument();
  });

  it("undoes the change when the request fails", async () => {
    answer(404, { error: "Script not found" });
    render(<ScriptDetail script={script} archived details={details} qr={QR} />);
    openMenu();
    fireEvent.click(item("Unarchive"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Script not found",
    );
    openMenu();
    expect(item("Unarchive")).toBeInTheDocument();
  });
});

describe("the expiry date's (i)", () => {
  const info = () =>
    screen.queryAllByRole("button", { name: "About this expiry date" });

  it("follows the Expiry Date on the detail page, not the Issue Date or a dash", () => {
    render(<ScriptDetail script={script} details={details} qr={QR} />);
    expect(info()).toHaveLength(1);
    expect(info()[0].parentElement).toHaveTextContent(/^2027-03-19$/);
    cleanup();

    render(
      <ScriptDetail
        script={script}
        details={{ ...details, expiryDate: "—" }}
        qr={QR}
      />,
    );
    expect(info()).toHaveLength(0);
  });

  it("follows the countdown's date on a card, and a tap on it does not open the script", () => {
    card({
      script: {
        ...script,
        expiry: { left: "6 months left", date: "Expires Apr 2, 2027" },
      },
    });
    expect(info()).toHaveLength(1);
    expect(info()[0].previousElementSibling).toHaveTextContent(
      "Expires Apr 2, 2027",
    );
    fireEvent.click(info()[0]);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tooltip"));
    expect(push).not.toHaveBeenCalled();
    cleanup();

    card();
    expect(info()).toHaveLength(0);
  });
});

describe("statuses", () => {
  it("shows a status the web does not know as a neutral badge", () => {
    card({ script: { ...script, status: "other", statusText: "On hold" } });
    expect(screen.getByText("On hold")).toHaveClass("bg-secondary-500");
  });
});
