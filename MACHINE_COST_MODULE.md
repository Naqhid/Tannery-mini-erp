# Machine Cost Module – User Guide

This guide explains what the Machine Cost screen does, how to use it, and how the numbers are worked out. It is written for everyday users of the ERP.

---

## 1. What is Machine Cost?

Machine Cost is where you record **how much it cost to run the machines** (for example Wet End machines or Finishing machines) for a production order.

**Simple example:** In one month the Finishing section made 800 leather pieces for an order. The spray machine cost Rs. 1,680 to run for that order (power, operator time, upkeep) and the buffing machine cost Rs. 800. You enter these two amounts in Machine Cost. The system adds them (Rs. 2,480) and divides by 800 pieces, so each piece carries **Rs. 3.10 of machine cost**. This Rs. 3.10 is then added to the material and general costs to get the full cost of one piece.

**Simple example.** Think of a factory that makes 100 leather pieces in the Wet End stage. To make them, the Drum ran all week and the Splitting Machine ran for two days. The factory spent ₹300 on the Drum and ₹200 on the Splitting Machine (power, wear, operator time and similar machine expenses). You enter those two amounts in Machine Cost. The system adds them up (₹500) and divides by 100 pieces, so you learn that **machine cost is ₹5 for every piece**. That ₹5 is what gets added to the price of each piece.

You enter this **separately for each process stage** (Wet End, Finishing, Packing, and so on). The system then divides the total by the number of pieces produced to show the **machine cost per piece**.

**Simple example**

Your tannery finishes 500 leather pieces in the Finishing stage this week. The machines used were a spray machine and a buffing machine. From your factory records, running them cost:

- Spray machine: ₹1,000 (power, labour and upkeep for the job)
- Buffing machine: ₹500

You enter ₹1,000 and ₹500 in Machine Cost. The system works out:

- Total machine cost: ₹1,000 + ₹500 = ₹1,500
- Machine cost per piece: ₹1,500 ÷ 500 pieces = **₹3 per piece**

So each finished piece carries ₹3 of machine cost. That ₹3 is added to the material and general cost to get the true cost of making one piece. If you sell a piece for ₹100 and its total cost is ₹90, you know your margin is ₹10.

This figure is used later in:

- The Standard / Actual Cost Sheet.
- The Costing Report and the Full Order Cost Sheet.
- The WIP (work in progress) value report.

---

## 2. Words you will see

| Term | What it means |
|---|---|
| **Production Plan** | The plan for an order. It has a Plan No. and one or more stages. |
| **Process Stage** | A step in production, such as Wet End, Finishing or Packing. Each stage gets its own cost entry. |
| **Planned Qty** | How many pieces were planned for that stage. |
| **Output Qty** | How many pieces were actually produced. It comes from Daily Production. |
| **Balance Qty** | Planned Qty minus Output Qty (never below zero). |
| **Machine** | A Cost Component that belongs to the group "Wet End Machines" or "Finishing Machines". |
| **Transaction No.** | The entry number, created automatically, like `MC-2026-12-0001` (year, month, running number). The running number starts again each month. |
| **Pending** | Saved but not final. You can still edit or delete it. |
| **Posted** | Final. It cannot be edited or deleted. |

---

## 3. Before you start (one-time setup)

1. **Add the machines.** Go to **Cost Component** and add each machine. Put it in the group **Wet End Machines** or **Finishing Machines**. Fill in its UOM and its standard Cost per UOM.
   - Components in any other group will not show up in Machine Cost. They appear in General Cost instead.
2. **Check Process Stages.** Make sure your stages (Wet End, Finishing, Packing, and so on) exist in the Process Stage master.
3. **Record production.** The plan must exist, and Daily Production must have output for the stage you want to cost. Without output you cannot enter cost.

---

## 4. The Machine Cost list screen

This screen shows all production plans so you can pick the one to cost.

### Filters and tabs

- **Process Stage:** All, Wet End, Finishing or Packing.
- **Show Completed orders:** tick to include finished orders. Untick to hide them.
- **Order Status tab:** shows every plan.
- **Transaction tab:** shows only plans that already have a machine cost entry.
- **Search box:** search by customer, plan no, article or color.
- You can click the column headings to sort, and choose 10, 25 or 50 rows per page.

### What each row shows

| Column | Meaning |
|---|---|
| Plan No., Customer, Article, Color | Details of the order |
| Planned Qty | Planned quantity of the **Wet End** stage only, not all stages added together |
| Completed Qty | Total produced across all stages |
| Balance Qty | Total still to be produced |
| Status | Overall status of the plan (see below) |

**How the plan status is decided**

1. Every stage is Completed: **Completed**.
2. Otherwise, any stage is In Progress: **In Progress**.
3. Otherwise, any stage is Posted: **Posted**.
4. Otherwise: **Pending**.

### Seeing the stages

Click the **arrow** at the start of a row to open the stage details. For each stage you see Planned, Completed and Balance quantities, the status, and the **Cost Entry** number (a dash means no cost entered yet). Stages are listed in production order.

### Opening a cost entry

- Click a **stage row** to open the existing entry for that stage. If none exists, a new one starts.
- Click the **main plan row** to start a new entry for the plan.

---

## 5. The Machine Cost entry screen

### Top section (details of the order)

- **Production Date:** today by default. You can change it until the entry is posted.
- **Transaction No.:** filled in automatically.
- **Plan No., Customer, Article, Color:** shown for reference.
- **Planned Qty, Output Qty, Balance Qty:** shown for reference.
- **Process Stage:** a drop-down. A ✓ beside a stage means that stage already has an entry.
  - Choose a stage that already has an entry and that entry opens.
  - Choose a stage with no entry and the screen resets for that stage: its own quantities, with no lines.
  - You can pick any active stage from the Process Stage master, not only the ones in the plan.

### The cost table

| Column | What to do or what it shows |
|---|---|
| **Group** | Fills in by itself when you pick the machine |
| **Machine Name** | Choose the machine. You can type to search. If it is missing, use the "Add Cost Component" link. |
| **UOM** | Fills in by itself |
| **Total Cost (INR)** | **You type this.** It is the total machine cost for that machine for this stage. |
| **Cost / UOM Actual (INR)** | Worked out for you: Total Cost ÷ Output Qty |
| **Cost / UOM Std (INR)** | The standard rate from the Cost Component. For reference only. |
| **Remarks** | Optional note |
| **Action** | The bin icon removes the line |

### Buttons

- **Add Line:** adds a new machine line.
- **Import from Previous Cost:** copies the lines from the latest earlier entry for the **same article** (and the same stage, if one is chosen). The amounts are copied and the per-piece figures are recalculated for the current output. If there is no earlier entry you will see "No previous machine cost found".
- **Save & Return:** saves the entry and goes back to the list. The status is **Pending**.
- **Post:** makes the entry final. A confirmation appears first. It is only available once the entry has been saved.
- **Print:** prints the page.
- **Export:** the PDF and Excel options are not working yet.

### Keyboard shortcuts

- **Enter** in the machine box moves to Total Cost, then to Remarks.
- **Enter** in Remarks adds a new line.
- **Ctrl + Enter** adds a new line from anywhere.

### Cost Summary (bottom of the screen)

- **Total Amount (INR):** all line costs added together.
- **Total Machine Cost / UOM Actual (INR):** Total Amount ÷ Output Qty. This is the machine cost per piece for the stage.

---

## 6. How the numbers are worked out

```
Cost per piece (each line) = Line Total Cost ÷ Output Qty
Total Amount               = Add up all Line Total Costs
Machine cost per piece     = Total Amount ÷ Output Qty
Balance Qty                = Planned Qty − Output Qty
```

**Example**

Output Qty = 500 pieces.

| Machine | Total Cost | Cost per piece |
|---|---|---|
| Drum 1 | 1,500.00 | 3.00 |
| Buffing Machine | 1,000.00 | 2.00 |
| **Total** | **2,500.00** | **5.00** |

- Results are rounded to 2 decimals.
- If Output Qty is 0, the per-piece values show 0.
- If Output Qty changes later, the per-piece values update automatically.
- The standard rate does **not** change the amount. You type the real total cost.

---

## 7. Rules the system enforces

| Situation | What happens |
|---|---|
| No output quantity for the stage | You see "Cost cannot be updated without output quantity". Add Line, Import, machine selection and Save are disabled. |
| The stage has no Planned Qty | Output is treated as zero, so you cannot enter cost. Set the planned qty on the plan first. |
| No machine selected on any line | You cannot save: "Add at least one machine before saving". |
| Output quantity is more than the planned quantity still available for that stage | Save is refused: "Output quantity cannot be greater than planned quantity. Available planned balance: N". If you have already costed part of the quantity in another entry for the same stage, only the rest is available. |
| Entry is Posted | It cannot be edited or deleted. |
| Standard Cost Sheet for the order is **Approved** or **Posted** | Machine cost for that order is **locked**. You cannot edit or delete entries. The lock also covers other plans with the same sales order and the same article. |
| You do not have write permission | You can view entries but cannot add, save, post or delete. |

---

## 8. Entry life cycle

```
New entry  --Save-->  Pending  --Post-->  Posted
                        |                    |
            can edit or delete        read only
                        |
      locked if the Standard Cost Sheet is Approved
```

Posting cannot be undone.

---

## 9. Step-by-step: entering machine cost

1. Open **Machine Cost** from the menu.
2. Find the plan using the search box or filters.
3. Click the arrow to see the stages, then click the stage you want to cost.
4. Check the top section: quantities, stage and date.
5. Click **Add Line** (or **Import from Previous Cost** if the same article was costed before).
6. Pick the machine. Group, UOM and standard rate fill in by themselves.
7. Type the **Total Cost (INR)** for that machine. Add a remark if needed.
8. Repeat for every machine used in that stage.
9. Check the **Cost Summary** at the bottom.
10. Click **Save & Return**.
11. When you are sure the figures are final, open the entry and click **Post**.
12. Repeat for the other stages of the order.

---

## 10. Where the machine cost is used afterwards

- **Standard / Actual Cost Sheet:** Machine Cost is one of the three cost parts, along with Material Cost and General Cost. Approving the sheet locks Machine and General cost.
- **Costing Report:** shows total machine cost for the order, the cost per sq.ft (General + Machine + Material ÷ completed quantity), and the difference from the selling price.
- **Stage Cost and Full Order Cost Sheet:** show machine cost for each stage and for the whole order, with cost per piece.
- **WIP report:** values work in progress using the **standard rate** of each machine multiplied by the WIP quantity, not the amount you typed.

---

## 11. Common problems and fixes

| What you see | Why it happens | What to do |
|---|---|---|
| "Cost cannot be updated without output quantity" | No Daily Production output for this stage, or no planned qty for the stage | Record production, or set the stage's planned qty on the plan |
| Machine list is empty | No active machine in the groups Wet End Machines or Finishing Machines | Add machines in **Cost Component** with one of those groups |
| "Output quantity cannot be greater than planned quantity" | Earlier entries for this stage already used the planned quantity | Reduce the quantity, or correct the earlier entry |
| "Cannot edit/delete … Approved and locked" | The Standard Cost Sheet for this order is Approved or Posted | Ask the person who approved it to change the sheet status |
| "Cannot edit a posted entry" | Posted entries are final | Contact your administrator |
| "No previous machine cost found for this article" | The article has not been costed before | Add the lines by hand |
| Planned Qty on the list does not match a stage's Planned Qty | The main row shows the Wet End stage only | Open the stage rows to see each stage's quantity |

---

## 12. Things to know

- Export to PDF / Excel does not work yet.
- A posted entry cannot be reversed.
- Each stage should have one entry per order. Use the stage drop-down to move between stages.
- The Process Stage filter on the list page offers only All, Wet End, Finishing and Packing.

---

## 13. Real-life example with sample data

All names and numbers below are made-up sample data. The module uses the same logic with your real data.

### 13.1 The situation

Corix Leather receives an order from a customer and produces it in three stages.

| Item | Sample value |
|---|---|
| Customer | Royal Footwear Pvt Ltd |
| Plan No. | PP-2026-0045 |
| Article | Full Grain Buffalo |
| Color | Tan |
| Order UOM | Pcs |

### 13.2 Step A: Master data that must exist

**Cost Components (machines)**

| Machine | Group | UOM | Standard Cost per UOM |
|---|---|---|---|
| Drum 1 | Wet End Machines | Pcs | 3.00 |
| Splitting Machine | Wet End Machines | Pcs | 1.50 |
| Spray Machine | Finishing Machines | Pcs | 2.00 |
| Buffing Machine | Finishing Machines | Pcs | 1.00 |
| Electricity (General) | Utilities | Pcs | 0.80 |

The "Electricity" component is in a different group. It will **not** appear in Machine Cost. It is used in General Cost.

**Process Stages master:** Wet End, Finishing, Packing.

### 13.3 Step B: The production plan and Daily Production

The plan has these stages:

| Stage | Planned Qty |
|---|---|
| Wet End | 1,000 |
| Finishing | 1,000 |
| Packing | 1,000 |

Daily Production shows what was actually made:

| Stage | Output Qty |
|---|---|
| Wet End | 950 |
| Finishing | 800 |
| Packing | 0 (not started) |

### 13.4 Step C: What the list screen shows

On the Machine Cost list the plan appears as one row:

| Plan No. | Customer | Article | Color | Planned Qty | Completed Qty | Balance Qty | Status |
|---|---|---|---|---|---|---|---|
| PP-2026-0045 | Royal Footwear Pvt Ltd | Full Grain Buffalo | Tan | 1,000 | 1,750 | 1,250 | In Progress |

How each value is fetched:

| Value | Where it comes from |
|---|---|
| Planned Qty = 1,000 | Planned qty of the **Wet End** stage only. It is not 3,000. |
| Completed Qty = 1,750 | 950 (Wet End) + 800 (Finishing) + 0 (Packing), the sum over all stages |
| Balance Qty = 1,250 | Sum of each stage's balance (see the stage table below) |
| Status = In Progress | At least one stage is in progress and not all stages are Completed |

Clicking the arrow opens the stages:

| Process Stage | Planned | Completed | Balance | Status | Cost Entry |
|---|---|---|---|---|---|
| Wet End | 1,000 | 950 | 50 | In Progress | — |
| Finishing | 1,000 | 800 | 200 | In Progress | — |
| Packing | 1,000 | 0 | 1,000 | Pending | — |

The Balance shown here for the plan (1,250) is the sum of the three stage balances (50 + 200 + 1,000).

### 13.5 Step D: Costing the Wet End stage

The user clicks the **Wet End** row. The entry screen opens with these values fetched automatically:

| Field | Value | Fetched from |
|---|---|---|
| Production Date | 14-Dec-2026 | Today's date (can be changed) |
| Transaction No. | MC-2026-12-0001 | Next number in this month's series |
| Plan No. | PP-2026-0045 | The production plan |
| Customer | Royal Footwear Pvt Ltd | The order |
| Article / Color | Full Grain Buffalo / Tan | The order |
| Process Stage | Wet End | The stage you clicked |
| Planned Qty | 1,000 | The plan's Wet End stage |
| Output Qty | 950 | Daily Production total for this order's stage |
| Balance Qty | 50 | 1,000 − 950 |

The user clicks **Add Line** twice and picks the machines. When a machine is picked, the system fills in these fields:

| Field | Drum 1 | Splitting Machine | Fetched from |
|---|---|---|---|
| Group | Wet End Machines | Wet End Machines | The machine's Cost Component group |
| UOM | Pcs | Pcs | The machine's Cost Component |
| Cost / UOM Std | 3.00 | 1.50 | The machine's standard cost in Cost Component |

The user then types the real total cost from the factory records:

| Machine | Total Cost (typed) | Cost / UOM Actual (calculated) | Cost / UOM Std (fetched) |
|---|---|---|---|
| Drum 1 | 2,850.00 | 2,850 ÷ 950 = **3.00** | 3.00 |
| Splitting Machine | 1,900.00 | 1,900 ÷ 950 = **2.00** | 1.50 |

**Cost Summary**

| Item | Calculation | Result |
|---|---|---|
| Total Amount (INR) | 2,850 + 1,900 | **4,750.00** |
| Total Machine Cost / UOM Actual (INR) | 4,750 ÷ 950 | **5.00** |

The user clicks **Save & Return**. The system checks that 950 is not more than the planned balance for Wet End (1,000 − nothing already used = 1,000 available). The check passes. The entry is saved as **Pending** with number MC-2026-12-0001.

What this tells the user: Drum 1 cost exactly the standard rate (3.00). The Splitting Machine cost 2.00 per piece against a standard of 1.50, so it ran 0.50 per piece above standard.

### 13.6 Step E: Costing the Finishing stage

Back on the list, the plan's Wet End row now shows **MC-2026-12-0001** under Cost Entry. The user clicks the **Finishing** row.

| Field | Value | Fetched from |
|---|---|---|
| Transaction No. | MC-2026-12-0002 | The next number |
| Process Stage | Finishing | The stage you clicked |
| Planned Qty | 1,000 | The plan's Finishing stage |
| Output Qty | 800 | Daily Production for the Finishing stage |
| Balance Qty | 200 | 1,000 − 800 |

The user uses **Import from Previous Cost**. Because this article has no earlier Finishing entry, the system shows "No previous machine cost found for this article". So the user adds the lines by hand.

| Machine | Group (fetched) | Total Cost (typed) | Cost / UOM Actual | Cost / UOM Std (fetched) |
|---|---|---|---|---|
| Spray Machine | Finishing Machines | 1,680.00 | 1,680 ÷ 800 = 2.10 | 2.00 |
| Buffing Machine | Finishing Machines | 800.00 | 800 ÷ 800 = 1.00 | 1.00 |
| **Total** | | **2,480.00** | **3.10** | |

Total Machine Cost / UOM Actual = 2,480 ÷ 800 = **3.10**. The user saves, then clicks **Post** and confirms. The status changes to **Posted** and the entry becomes read only.

### 13.7 Step F: The next order for the same article

Two weeks later a new plan is made for the same article, Full Grain Buffalo. The user opens the Wet End stage and clicks **Import from Previous Cost**. The system looks for the latest earlier entry with the same article and stage (excluding the current one) and finds MC-2026-12-0001.

| Fetched from the old entry | Result on the new screen |
|---|---|
| Machine names, groups, UOM | Drum 1 and Splitting Machine appear |
| Amounts (2,850 and 1,900) | Copied as typed amounts |
| Cost / UOM Actual | **Recalculated** using the new order's output qty |

If the new output is 1,000 pieces, Drum 1 shows 2,850 ÷ 1,000 = 2.85. The user adjusts the amounts to the real figures and saves.

### 13.8 Step G: What the other reports pick up

Using the sample data above (Wet End and Finishing costed):

| Report | What it fetches | Sample result |
|---|---|---|
| **Machine Cost list** | Entry numbers per stage | Wet End: MC-2026-12-0001, Finishing: MC-2026-12-0002 |
| **Costing Report** | Sum of machine cost totals for the plan | 4,750 + 2,480 = **7,230.00** |
| **Full Order Cost Sheet** | Material + General + Machine, and output | Machine part = 7,230 (added to material and general cost) |
| **WIP report** | Standard cost per UOM of each machine × WIP quantity for that stage | Explained below |
| **Standard / Actual Cost Sheet** | Machine Cost as one of three cost sources | Machine Cost = 7,230 |

**WIP example (Wet End).** Pieces that finished Wet End but have not finished Finishing are work in progress. Say 150 pieces (950 − 800) are in that position. The WIP report adds the **standard** rates of the Wet End machine lines (3.00 + 1.50 = 4.50) and multiplies by the WIP quantity:

4.50 × 150 = **675.00** machine WIP cost.

This uses the standard rate, not the amounts typed in the entry.

### 13.9 Step H: What happens when the Standard Cost Sheet is approved

The manager approves the Standard Cost Sheet for PP-2026-0045. From then on:

| Action on Wet End / Finishing entries | Result |
|---|---|
| Edit a Pending entry | Blocked: "Cannot edit: the standard cost for this order is Approved and locked" |
| Delete a Pending entry | Blocked with the same kind of message |
| Open a Posted entry | View only (it was already locked by being Posted) |

The lock also applies to other plans with the **same sales order and same article**.

### 13.10 Quick summary: what is fetched and what is typed

| On the entry screen | Typed by the user | Fetched or calculated by the system |
|---|---|---|
| Production Date | Optional change | Today's date |
| Transaction No. | | Next number in the month |
| Plan, Customer, Article, Color | | Production plan and order |
| Process Stage | Pick from drop-down | Stage list from the plan and the Process Stage master |
| Planned Qty | | Plan's stage planned qty |
| Output Qty | | Daily Production total for the stage |
| Balance Qty | | Planned − Output |
| Machine Name | Pick from list | Machines in the Cost Component master (machine groups only) |
| Group, UOM | | Machine's Cost Component |
| Cost / UOM Std | | Machine's standard cost in Cost Component |
| **Total Cost (INR)** | **Typed** | |
| Cost / UOM Actual | | Total Cost ÷ Output Qty |
| Remarks | Optional | |
| Total Amount | | Sum of line Total Costs |
| Total Machine Cost per UOM | | Total Amount ÷ Output Qty |
| Status | Post button | Pending after save, Posted after post |
