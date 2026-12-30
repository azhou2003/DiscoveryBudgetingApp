import { useState } from "react";
import { Trash2 } from "lucide-react";
import { months } from "../../lib/plan";
import { Modal, Num } from "./controls";

export default function SpendEditor({ existing, month, save, close }) {
  const [name, rename] = useState(existing?.name ?? "");
  const [amount, setAmount] = useState(existing?.amount ?? null);
  const cents = Math.round(amount * 100);
  return (
    <Modal title={existing ? "Edit spend" : "Add spend"} close={close}>
      <p>
        Recorded once in {months[month]} as unplanned spending. You can go over
        budget.
      </p>
      <label>
        What was it?
        <input
          autoFocus
          maxLength={100}
          placeholder="Birthday gift, weekend trip…"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <Num
        label="Amount spent"
        value={amount}
        onChange={setAmount}
        step={0.01}
      />
      <div className="actions">
        {existing ? (
          <button className="danger" onClick={() => save(null)}>
            <Trash2 />
            Remove
          </button>
        ) : (
          <button onClick={close}>Cancel</button>
        )}
        <button
          className="primary"
          disabled={!name.trim() || cents <= 0}
          onClick={() =>
            save({ name: name.trim(), amount: cents / 100, month })
          }
        >
          {existing ? "Save changes" : "Add spend"}
        </button>
      </div>
    </Modal>
  );
}
