import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  MedicationScript,
  ScriptDetails,
  ScriptGroup,
} from "../model/script";
import type { AslSetup } from "../model/validation";
import { AddScriptModal } from "./add-script-modal";
import { AslSetupForm } from "./asl-setup-form";
import { MyScripts } from "./my-scripts";
import { ScriptDetail } from "./script-detail";

const refresh = vi.fn();
const prefetch = vi.fn();
const router = { push: vi.fn(), refresh, prefetch };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}));

const fetchMock = vi.fn();
const answer = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
const sent = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    body: JSON.parse(String((init as RequestInit).body)),
  }));

beforeEach(() => {
  refresh.mockClear();
  prefetch.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("the token modal", () => {
  const open = () => {
    const onClose = vi.fn();
    render(<AddScriptModal initialStep="manual" onClose={onClose} />);
    const type = (value: string) =>
      fireEvent.change(screen.getByLabelText("eScript Token"), {
        target: { value },
      });
    const submit = () =>
      fireEvent.click(screen.getByRole("button", { name: "Submit Script" }));
    return { onClose, type, submit };
  };

  it("refuses a token the API would refuse without calling it", () => {
    const { type, submit } = open();
    type("31KR320BPVFK6NXTX2");
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A token that starts with 3 includes a hyphen",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("adds the normalised token, then closes and reloads the list", async () => {
    answer(200, { ok: true });
    const { onClose, type, submit } = open();
    type(" 21kr32j3y51xkm1xk7 ");
    submit();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent()).toEqual([
      { url: "/api/scripts/add", body: { token: "21KR32J3Y51XKM1XK7" } },
    ]);
    expect(refresh).toHaveBeenCalled();
  });

  it("tells the user a script that is not active was not added", async () => {
    answer(422, { error: "This script is cancelled and cannot be added." });
    const { onClose, type, submit } = open();
    type("21KR3297P18FCJM791");
    submit();
    const popup = await screen.findByRole("dialog", {
      name: "Script not added",
    });
    expect(popup).toHaveTextContent(
      "This script is cancelled and cannot be added.",
    );
    fireEvent.click(within(popup).getByRole("button", { name: "OK" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("explains where the token is, over the token step", () => {
    const { onClose } = open();
    fireEvent.click(
      screen.getByRole("button", { name: "Where do I find my token?" }),
    );
    const help = screen.getByRole("dialog", {
      name: "Where do I find my token?",
    });
    expect(help).toHaveTextContent("SMS or email");
    expect(
      within(help).getByRole("link", { name: "Read the help article" }),
    ).toHaveAttribute(
      "href",
      "/help/prescriptions-scripts/where-to-find-my-escript-token",
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Where do I find my token?" }),
    ).toBeNull();
    expect(screen.getByRole("dialog", { name: "Add a script" })).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows the API's message under the field and lets the user retry", async () => {
    answer(404, { error: "eScript Token not found" });
    const { onClose, type, submit } = open();
    type("21KR32AAAAAAAAAAAA");
    submit();
    expect(
      await screen.findByText("eScript Token not found"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit Script" })).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("says so under the field when the script is already in the list", async () => {
    answer(409, { error: "This script is already in your list." });
    const { onClose, type, submit } = open();
    type("21KR32J3Y51XKM1XK7");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This script is already in your list.",
    );
    expect(screen.getByLabelText("eScript Token")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("personal notes", () => {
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
    personalNotes: "Old note",
  };
  const open = (tags: string[] = []) => {
    render(
      <ScriptDetail
        script={{ ...script, tags }}
        details={details}
        qr={{ size: 1, path: "M0 0h1v1h-1z" }}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Edit notes and tags" }),
    );
  };
  const note = () => screen.getByLabelText("Add Note");
  const write = (html: string) => {
    note().innerHTML = html;
    fireEvent.input(note());
  };
  const edit = (text: string) => {
    open();
    note().textContent = text;
    fireEvent.input(note());
  };

  it("saves the note by the script's opaque id and shows the saved text", async () => {
    answer(200, { ok: true });
    edit("  Take with food ");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("Take with food", { selector: "p" }),
    ).toBeInTheDocument();
    expect(sent()).toEqual([
      {
        url: "/api/scripts/note",
        body: { id: "0123456789abcdef", notes: "  Take with food" },
      },
    ]);
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("adds tags with Enter or a comma, lower-cased, and saves only the tags", async () => {
    answer(200, { ok: true });
    open(["diabetes"]);
    const field = screen.getByLabelText("Add Tag");
    fireEvent.change(field, { target: { value: "Twice-Daily" } });
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.change(field, { target: { value: "with-food, diabetes" } });
    fireEvent.keyDown(field, { key: "," });
    fireEvent.click(screen.getByRole("button", { name: "Remove diabetes" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("twice-daily")).toBeInTheDocument();
    expect(sent()).toEqual([
      {
        url: "/api/scripts/tags",
        body: { id: "0123456789abcdef", tags: ["twice-daily", "with-food"] },
      },
    ]);
  });

  it("keeps the dialog open with the API's message when saving fails", async () => {
    answer(404, { error: "Script not Found" });
    edit("New note");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Script not Found")).toBeInTheDocument();
    expect(note()).toHaveTextContent("New note");
  });

  it("makes chips from a pasted comma list, however long", () => {
    open();
    const list =
      "morning, evening, with-food, important, diabetes, cholesterol";
    fireEvent.change(screen.getByLabelText("Add Tag"), {
      target: { value: list + "," },
    });
    expect(
      within(screen.getByRole("list", { name: "Tags" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(list.split(", "));
    expect(screen.getByLabelText("Add Tag")).toHaveValue("");
  });

  it("sends nothing while a tag is too long", () => {
    edit("New note");
    fireEvent.change(screen.getByLabelText("Add Tag"), {
      target: { value: "x".repeat(31) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A tag can be up to 30 characters",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the saved note when only the tags fail", async () => {
    answer(200, { ok: true });
    answer(404, { error: "Script not Found" });
    edit("New note");
    fireEvent.change(screen.getByLabelText("Add Tag"), {
      target: { value: "morning" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText(
        "Your note was saved, but not the tags: Script not Found",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("New note", { selector: "p" })).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("moves focus into the dialog and back to Edit on close", () => {
    render(
      <ScriptDetail
        script={script}
        details={details}
        qr={{ size: 1, path: "M0 0h1v1h-1z" }}
      />,
    );
    const editButton = screen.getByRole("button", {
      name: "Edit notes and tags",
    });
    editButton.focus();
    fireEvent.click(editButton);
    expect(screen.getByRole("dialog")).toContainElement(
      document.activeElement as HTMLElement,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]);
    expect(document.activeElement).toBe(editButton);
  });

  it("bolds the words around the caret up to the punctuation", () => {
    const command = vi.fn((name: string) => {
      if (name === "bold")
        getSelection()!
          .getRangeAt(0)
          .surroundContents(document.createElement("b"));
      return true;
    });
    document.execCommand = command;
    document.queryCommandState = () => false;
    open();
    write("<div>Take with food, twice a day.</div>");
    note().focus();
    const text = note().querySelector("div")!.firstChild!;
    getSelection()!.collapse(text, 7);
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(getSelection()!.getRangeAt(0).toString()).toBe("Take with food");
    expect(command).toHaveBeenCalledWith("bold");
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    Reflect.deleteProperty(document, "queryCommandState");
  });

  it("formats the words of each line, never the list markers", () => {
    const selected: string[] = [];
    const picked = () => getSelection()!.getRangeAt(0);
    document.execCommand = vi.fn((name: string) => {
      if (name === "bold") {
        selected.push(picked().toString());
        picked().surroundContents(document.createElement("b"));
      }
      return true;
    });
    document.queryCommandState = () => false;
    open();
    write("<div>• alpha</div><div>2. beta</div>");
    note().focus();
    getSelection()!.selectAllChildren(note());
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(selected).toEqual(["alpha", "beta"]);
    expect(note().innerHTML).toBe(
      "<div>• <b>alpha</b></div><div>2. <b>beta</b></div>",
    );
    expect(getSelection()!.toString()).toContain("• alpha");
    Reflect.deleteProperty(document, "queryCommandState");
  });

  it("pastes plain text, no longer than the room left", () => {
    const command = vi.fn();
    document.execCommand = command;
    edit("x".repeat(495));
    fireEvent.paste(note(), {
      clipboardData: { getData: () => "1234567890" },
    });
    expect(command).toHaveBeenCalledWith("insertText", false, "12345");
  });

  it("focuses the note field from its label", () => {
    open();
    fireEvent.click(screen.getByText("Add Note"));
    expect(document.activeElement).toBe(note());
  });

  it("opens a formatted note formatted", () => {
    render(
      <ScriptDetail
        script={script}
        details={{ ...details, personalNotes: "Take **with food**" }}
        qr={{ size: 1, path: "M0 0h1v1h-1z" }}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Edit notes and tags" }),
    );
    expect(note().querySelector("b")).toHaveTextContent("with food");
    expect(note()).not.toHaveTextContent("**");
  });

  it("saves bold words as marks and shows them bold", async () => {
    answer(200, { ok: true });
    open();
    write("Take <b>with food</b>");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const bold = await screen.findByText("with food", { selector: "span" });
    expect(bold).toHaveClass("font-bold");
    expect(sent()[0].body.notes).toBe("Take **with food**");
  });

  it("starts the next item on Enter in a list", () => {
    const command = vi.fn();
    document.execCommand = command;
    open();
    write("<div>1. Test one</div>");
    const text = note().querySelector("div")!.firstChild!;
    getSelection()!.collapse(text, text.textContent!.length);
    fireEvent.keyDown(note(), { key: "Enter" });
    expect(command).toHaveBeenCalledWith("insertParagraph");
    expect(command).toHaveBeenCalledWith("insertText", false, "2. ");
  });

  it("ends the list on Enter in an empty item", () => {
    open();
    write("<div>• Take with food</div><div>• </div>");
    const empty = note().querySelectorAll("div")[1].firstChild!;
    getSelection()!.collapse(empty, 2);
    fireEvent.keyDown(note(), { key: "Enter" });
    expect(note().querySelectorAll("div")[1]).toHaveTextContent(/^$/);
  });

  it("numbers on from the numbered line above", () => {
    open();
    write("<div>1. Test one</div><div>Test two</div>");
    const second = note().querySelectorAll("div")[1].firstChild!;
    getSelection()!.collapse(second, 0);
    fireEvent.click(screen.getByRole("button", { name: "Numbered list" }));
    expect(note().querySelectorAll("div")[1]).toHaveTextContent("2. Test two");
  });

  it("turns the current line into a bullet", () => {
    edit("Take with food");
    fireEvent.click(screen.getByRole("button", { name: "Bulleted list" }));
    expect(note()).toHaveTextContent("• Take with food");
  });

  it("sends nothing on Cancel", () => {
    edit("Not saved");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText("Old note", { selector: "p" })).toBeInTheDocument();
  });
});

describe("conformance on the script page", () => {
  const base: MedicationScript = {
    kind: "medication",
    id: "0123456789abcdef",
    token: "21KR3297P18FCJM791",
    status: "active",
    secure: true,
    addedOn: "2026-11-06",
    hidden: false,
    canHide: false,
    canDelete: false,
    patient: "Ann Lee",
    name: "norfloxacin 400mg TAB",
    form: "400mg Tab",
    detail: "400mg Tab • 1 repeat left • Paper prescription",
    tags: [],
    paper: true,
  };
  const details: ScriptDetails = {
    form: "Tab",
    suppliesLeft: "4",
    quantity: "30",
    strength: "400mg",
    route: "Oral",
    prescriber: "Darlene Crawford",
    clinic: null,
    issueDate: "2026-03-19",
    expiryDate: "2027-03-19",
    doctorNotes: "Take ONE tablet daily",
    personalNotes: null,
  };

  it("shows a paper prescription in place of the QR code, with its token", () => {
    render(<ScriptDetail script={base} details={details} />);
    expect(screen.getByText("Paper Prescription")).toBeInTheDocument();
    expect(
      screen.getByText("Physical copy required when dispensing."),
    ).toBeInTheDocument();
    expect(screen.getByText("Token: 21KR3297P18FCJM791")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /QR code/ })).toBeNull();
  });

  it("says a script that is no longer active cannot be dispensed", () => {
    render(
      <ScriptDetail
        script={{
          ...base,
          status: "other",
          statusText: "Disabled",
          paper: false,
        }}
        details={details}
      />,
    );
    expect(
      screen.getByText("This script is disabled and cannot be dispensed."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Paper Prescription")).toBeNull();
    expect(screen.getByText("Token: 21KR3297P18FCJM791")).toBeInTheDocument();
  });

  it("names the notes Prescriber's Notes and shows numbers without units", () => {
    render(<ScriptDetail script={base} details={details} />);
    expect(screen.getByText("Prescriber’s Notes")).toBeInTheDocument();
    expect(screen.queryByText("Doctor’s Notes")).toBeNull();
    expect(screen.getByText("Tab")).toBeInTheDocument();
  });
});

describe("the script page", () => {
  it("has one Back, with My Scripts when there is no screen to go back to", () => {
    render(
      <ScriptDetail
        script={{
          kind: "token",
          id: "0123456789abcdef",
          token: "21KR32J3Y51XKM1XK7",
          status: "active",
          secure: false,
          addedOn: "2026-11-06",
          hidden: false,
          canHide: false,
          canDelete: true,
          patient: "Ann Lee",
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      "/scripts",
    );
  });
});

describe("the ASL setup form", () => {
  const fill = () => {
    const onContinue = vi.fn<(values: AslSetup) => Promise<string | null>>(
      async () => null,
    );
    render(<AslSetupForm onContinue={onContinue} />);
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    type("First Name", "Grace");
    type("Last Name", "Walker");
    type("Date of Birth", "28021991");
    type("Activation Code", "AB12-C3D");
    return onContinue;
  };
  const submit = () =>
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  it("continues with the four fields, without a permission box", async () => {
    const onContinue = fill();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByLabelText("Activation Code")).toHaveAttribute(
      "placeholder",
      "e.g., 123-ABCD",
    );
    submit();
    await waitFor(() => expect(onContinue).toHaveBeenCalled());
    expect(onContinue.mock.calls[0][0]).toEqual({
      firstName: "Grace",
      lastName: "Walker",
      dob: "28/02/1991",
      activationCode: "AB12-C3D",
    });
  });

  it("asks for every field before it continues", async () => {
    const onContinue = vi.fn(async () => null);
    render(<AslSetupForm onContinue={onContinue} />);
    submit();
    expect(
      await screen.findByText("Activation code is required"),
    ).toBeInTheDocument();
    expect(screen.getByText("First name is required")).toBeInTheDocument();
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("turns a pasted or autofilled ISO date into DD/MM/YYYY", () => {
    render(<AslSetupForm onContinue={vi.fn()} />);
    const dob = screen.getByLabelText("Date of Birth");
    for (const value of ["1991-02-28", "1991/02/28", "DOB - 1991-02-28"]) {
      fireEvent.change(dob, { target: { value } });
      expect(dob).toHaveValue("28/02/1991");
    }
    fireEvent.change(dob, { target: { value: "1991-2-8" } });
    expect(dob).toHaveValue("08/02/1991");
    fireEvent.change(dob, { target: { value: "2802" } });
    expect(dob).toHaveValue("28/02");
    fireEvent.change(dob, { target: { value: "28/02/1991" } });
    expect(dob).toHaveValue("28/02/1991");
  });

  it("explains the activation code", () => {
    fill();
    expect(
      screen.queryByRole("link", {
        name: "Learn more about privacy and data usage",
      }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "I don't have my activation code" }),
    );
    const help = screen.getByRole("dialog", {
      name: "Don’t have an activation code?",
    });
    expect(help).toHaveTextContent("8 characters, including a hyphen");
    expect(
      within(help).getByRole("link", { name: "Read the help article" }),
    ).toHaveAttribute(
      "href",
      "/help/prescriptions-scripts/setting-up-active-script-list",
    );
    fireEvent.click(within(help).getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("My Scripts", () => {
  const med = (id: string, name: string): MedicationScript => ({
    kind: "medication",
    id,
    token: `21KR32${id.toUpperCase().padEnd(12, "X")}`,
    status: "active",
    secure: false,
    addedOn: "2026-11-06",
    hidden: false,
    canHide: false,
    canDelete: true,
    patient: "Ann Lee",
    name,
    form: "400mg tablet",
    detail: "400mg tablet • 5 repeats left",
    tags: [],
  });
  const groups: ScriptGroup[] = [
    {
      name: "Ann Lee",
      initials: "AL",
      avatarClass: "bg-primary-500",
      scripts: [
        med("aaaaaaaaaaaaaaaa", "Norfloxacin 400mg"),
        med("bbbbbbbbbbbbbbbb", "Metformin 500mg"),
      ],
    },
  ];
  const titles = () =>
    screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);
  const menuOf = (name: string) =>
    fireEvent.click(
      within(
        screen
          .getByRole("heading", { name })
          .closest("[role=button]") as HTMLElement,
      ).getByRole("button", { name: "More options" }),
    );
  const filterBy = (status: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = screen.getByRole("dialog", { name: "Filter By" });
    fireEvent.click(within(sheet).getByRole("button", { name: status }));
    fireEvent.click(
      within(sheet).getByRole("button", { name: "Apply Filters" }),
    );
  };

  it("loads one script's page ahead, again with each list", () => {
    const view = render(<MyScripts groups={groups} synced={false} />);
    expect(prefetch).toHaveBeenCalledTimes(1);
    expect(prefetch).toHaveBeenCalledWith(
      "/scripts/detail?id=aaaaaaaaaaaaaaaa",
    );
    view.rerender(<MyScripts groups={groups} synced={false} />);
    expect(prefetch).toHaveBeenCalledTimes(1);
    view.rerender(<MyScripts groups={[{ ...groups[0] }]} synced={false} />);
    expect(prefetch).toHaveBeenCalledTimes(2);
  });

  it("moves an archived script out of the list and under Archived", async () => {
    answer(200, { ok: true });
    render(
      <MyScripts
        groups={groups}
        synced={false}
        archived={["bbbbbbbbbbbbbbbb"]}
      />,
    );
    expect(titles()).toEqual(["Norfloxacin 400mg"]);

    menuOf("Norfloxacin 400mg");
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    expect(titles()).toEqual([]);
    expect(
      screen.getByText(
        "All your scripts are archived. Pick Archived in Filters to see them.",
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(sent()).toEqual([
      {
        url: "/api/scripts/archive",
        body: { id: "aaaaaaaaaaaaaaaa", archived: true },
      },
    ]);

    filterBy("Archived");
    expect(titles()).toEqual(["Norfloxacin 400mg", "Metformin 500mg"]);
    answer(200, { ok: true });
    menuOf("Metformin 500mg");
    fireEvent.click(screen.getByRole("menuitem", { name: "Unarchive" }));
    expect(titles()).toEqual(["Norfloxacin 400mg"]);
  });

  it("puts a script back with the reason when archiving fails", async () => {
    answer(502, { error: "The service is not available right now." });
    render(<MyScripts groups={groups} synced={false} />);
    menuOf("Metformin 500mg");
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    expect(
      await screen.findByText("The service is not available right now."),
    ).toBeInTheDocument();
    expect(titles()).toEqual(["Norfloxacin 400mg", "Metformin 500mg"]);
  });

  it("drops a deleted card with the list the server sends next", async () => {
    answer(200, { ok: true });
    const view = render(<MyScripts groups={groups} synced={false} />);
    menuOf("Metformin 500mg");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(sent()).toEqual([
      { url: "/api/scripts/delete", body: { id: "bbbbbbbbbbbbbbbb" } },
    ]);
    view.rerender(
      <MyScripts
        groups={[{ ...groups[0], scripts: [groups[0].scripts[0]] }]}
        synced={false}
      />,
    );
    expect(titles()).toEqual(["Norfloxacin 400mg"]);
    expect(screen.queryByRole("dialog")).toBeNull();

    view.rerender(<MyScripts groups={[{ ...groups[0] }]} synced={false} />);
    expect(titles()).toEqual(["Norfloxacin 400mg", "Metformin 500mg"]);
  });

  it("shows an archived script that was deleted and added again", async () => {
    answer(200, { ok: true });
    const view = render(<MyScripts groups={groups} synced={false} />);
    menuOf("Metformin 500mg");
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    view.rerender(
      <MyScripts
        groups={[{ ...groups[0] }]}
        archived={["bbbbbbbbbbbbbbbb"]}
        synced={false}
      />,
    );
    expect(titles()).toEqual(["Norfloxacin 400mg"]);
    view.rerender(
      <MyScripts
        groups={[{ ...groups[0], scripts: [groups[0].scripts[0]] }]}
        synced={false}
      />,
    );
    view.rerender(<MyScripts groups={[{ ...groups[0] }]} synced={false} />);
    expect(titles()).toEqual(["Norfloxacin 400mg", "Metformin 500mg"]);
  });

  it("keeps a change on screen while the server has not caught up", async () => {
    let finish: (res: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const view = render(<MyScripts groups={groups} synced={false} />);
    menuOf("Metformin 500mg");
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    view.rerender(<MyScripts groups={[{ ...groups[0] }]} synced={false} />);
    expect(titles()).toEqual(["Norfloxacin 400mg"]);
    finish(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(titles()).toEqual(["Norfloxacin 400mg"]);
  });

  it("says the service is unavailable when the request cannot be sent", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<MyScripts groups={groups} synced={false} />);
    menuOf("Metformin 500mg");
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    expect(
      await screen.findByText(
        "The service is not available right now. Please try again.",
      ),
    ).toBeInTheDocument();
    expect(titles()).toEqual(["Norfloxacin 400mg", "Metformin 500mg"]);
  });

  it("slides the filters up as the menu sheets do on phones", () => {
    render(<MyScripts groups={groups} synced={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = screen.getByRole("dialog", { name: "Filter By" });
    const [scrim, panel] = Array.from(sheet.children);
    expect(scrim).toHaveClass(
      "bg-scrim",
      "max-sm:motion-safe:animate-page-fade",
    );
    expect(panel).toHaveClass("max-sm:motion-safe:animate-sheet-in");
  });

  it("enables Clear All once something is picked", () => {
    render(<MyScripts groups={groups} synced={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = screen.getByRole("dialog", { name: "Filter By" });
    const clear = within(sheet).getByRole("button", { name: "Clear All" });
    expect(clear).toBeDisabled();
    fireEvent.click(within(sheet).getByRole("button", { name: "Active" }));
    expect(clear).toBeEnabled();
    fireEvent.click(clear);
    expect(
      within(sheet).getByRole("button", { name: "Active" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(clear).toBeDisabled();
  });

  describe("the + button", () => {
    const plus = () =>
      fireEvent.click(screen.getByRole("button", { name: "Add a script" }));
    const connectAsl = () =>
      screen.queryByRole("link", { name: "Connect ASL Now" });

    it("opens the token step while the empty state shows the choices", () => {
      render(<MyScripts groups={[]} synced={false} />);
      expect(connectAsl()).toHaveAttribute("href", "/scripts/connect-asl");
      plus();
      expect(screen.getByRole("dialog")).toHaveAccessibleName("Add a script");
      expect(screen.getByLabelText("eScript Token")).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("offers both ways over a list without the ASL", () => {
      render(<MyScripts groups={groups} synced={false} />);
      plus();
      const chooser = screen.getByRole("dialog", { name: "Add Script" });
      expect(
        within(chooser).getByRole("link", { name: "Connect ASL Now" }),
      ).toBeInTheDocument();
      fireEvent.click(
        within(chooser).getByRole("button", { name: "Add Manually" }),
      );
      expect(screen.getByRole("dialog")).toHaveAccessibleName("Add a script");
    });

    it("leaves Connect ASL out once the ASL is connected", () => {
      const view = render(<MyScripts groups={[]} synced />);
      expect(connectAsl()).toBeNull();
      expect(
        screen.getByRole("button", { name: "Add Manually" }),
      ).toBeInTheDocument();
      plus();
      expect(screen.getByRole("dialog")).toHaveAccessibleName("Add a script");
      view.unmount();

      render(<MyScripts groups={groups} synced />);
      plus();
      expect(screen.getByRole("dialog")).toHaveAccessibleName("Add a script");
      expect(connectAsl()).toBeNull();
    });

    it("offers both ways when the list could not be loaded", () => {
      render(<MyScripts groups={[]} synced={false} error="Not available" />);
      plus();
      expect(
        screen.getByRole("dialog", { name: "Add Script" }),
      ).toBeInTheDocument();
    });
  });

  it("leaves Tags out of the filters while no script has tags", () => {
    render(<MyScripts groups={groups} synced={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.queryByLabelText("Tags")).toBeNull();
    cleanup();

    const tagged = [
      {
        ...groups[0],
        scripts: [{ ...groups[0].scripts[0], tags: ["diabetes"] }],
      },
    ];
    render(<MyScripts groups={tagged} synced={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByLabelText("Tags")).toBeInTheDocument();
  });
});
