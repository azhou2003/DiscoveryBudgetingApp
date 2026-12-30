import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Choice, Modal, monthOptions, Num } from "./controls";

const treatments = { taxed: "Taxed", untaxed: "Untaxed" };

export default function IncomeEditor({ existing, month, save, close }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [amount, setAmount] = useState(existing?.amount ?? null);
  const [selectedMonth, setMonth] = useState(existing?.month ?? month);
  const [treatment, setTreatment] = useState(
    existing?.taxed === false ? "untaxed" : "taxed",
  );
  const cents = Math.round(amount * 100);
  const taxed = treatment === "taxed";

  function submit(event) {
    event.preventDefault();
    if (!name.trim() || cents <= 0) return;
    save({ name: name.trim(), amount: cents / 100, month: selectedMonth, taxed });
  }

  return (
    <Modal
      title={existing ? "Edit one-time income" : "Add one-time income"}
      close={close}
    >
      <form className="income-event-form" onSubmit={submit}>
        <label>
          Income name
          <input
            autoFocus
            maxLength={100}
            placeholder="Bonus, gift, side project…"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <Num direct label="Amount received" value={amount} onChange={setAmount} />
        <Choice
          label="Month"
          value={selectedMonth}
          options={monthOptions}
          onChange={(value) => setMonth(Number(value))}
        />
        <Choice
          label="Tax treatment"
          value={treatment}
          options={treatments}
          onChange={setTreatment}
        />
        <p className="muted">
          {taxed
            ? "Uses your Income tab’s marginal income tax rates or manual overrides. Payroll taxes are excluded."
            : "The full amount is added to this month’s take-home pay."}
        </p>
        <div className="actions">
          {existing ? (
            <button type="button" className="danger" onClick={() => save(null)}>
              <Trash2 />
              Remove
            </button>
          ) : (
            <button type="button" onClick={close}>
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="primary"
            disabled={!name.trim() || cents <= 0}
          >
            {existing ? "Save changes" : "Add income"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
