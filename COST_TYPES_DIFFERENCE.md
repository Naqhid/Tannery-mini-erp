# Machine Cost vs General Cost vs Standard Cost – What is the Difference?

In this ERP the three names are not three alternatives. **Machine Cost and General Cost are two kinds of cost you enter. The Standard Cost Sheet is the final document that adds them up** (together with Material Cost) to give the full cost of an order.

---

## 1. One-line answers

| Name | In one line |
|---|---|
| **Material Cost** | The cost of raw materials and chemicals issued to production. |
| **Machine Cost** | What it cost to run the **machines** (Wet End and Finishing machines). |
| **General Cost** | Every **other** running expense that is not a machine (for example electricity, labour, water, effluent treatment). |
| **Standard Cost Sheet** | The summary sheet for an order. It collects Material, Machine and General cost stage by stage, adds rejection, and gives the cost per piece. When you **Approve** it, Machine and General cost for that order are locked. |

---

## 2. How they fit together

```
 Material Cost  ─┐
                 │
 Machine Cost   ─┼──▶  Standard Cost Sheet  ──▶  Cost per piece / per sq.ft
                 │            (per order,            + Rejection cost
 General Cost   ─┘             stage by stage)       + Approval (locks the costs)
```

---

## 3. Machine Cost vs General Cost

They work almost the same way on screen. The difference is **what you are costing**.

| Point | Machine Cost | General Cost |
|---|---|---|
| What it covers | Machine running costs | All other running expenses |
| Items you pick | Cost Components in the groups **Wet End Machines** and **Finishing Machines** | Cost Components in **any other group** |
| Example items | Drum, Splitting Machine, Spray Machine, Buffing Machine | Electricity, Water, Labour, Effluent Treatment |
| Where the items are set up | Cost Component master | Cost Component master (same screen) |
| Column for the item | "Machine Name" | "Cost Category" |
| Who types the amount | You type **Total Cost (INR)** | You type **Total Cost (INR)** |
| Cost per piece | Total Cost ÷ Output Qty | Total Cost ÷ Output Qty |
| Standard rate shown | Yes, "Cost / UOM Std" (reference only) | Yes, "Cost / UOM Std" (reference only) |
| Entered per stage | Yes | Yes |
| Needs output qty | Yes | Yes |
| Status | Pending, then Posted | Pending, then Posted |
| Import from Previous Cost | Yes (same article and stage) | Yes (same article and stage) |
| Locked when Standard Cost Sheet is Approved | Yes | Yes |
| Transaction number | `MC-YYYY-MM-NNNN` | A separate series for General Cost |

**Why two screens?** The Cost Component master holds both kinds. The two screens simply split the list: Machine Cost shows only the machine groups, and General Cost shows everything except the machine groups. This keeps machine expenses and overhead expenses apart in reports.

---

## 4. Standard Cost Sheet – how it differs

| Point | Machine / General Cost | Standard Cost Sheet |
|---|---|---|
| Purpose | Capture one kind of cost | Combine all costs for an order |
| Who enters data | You type the amounts | Mostly **fetched** from Material Issue, Machine Cost and General Cost. You choose date, description, currency and status. |
| Level | One entry per order and stage | One sheet per order, showing every stage |
| Contains | Only its own cost lines | Material, Machine and General cost, stage by stage |
| Rejection | Not handled | Adds the cost of rejected pieces for each stage |
| Output | Cost per piece for that cost type | Total cost, cost per piece, cost per sq.ft, grand total including rejection |
| Status | Pending, Posted | Draft, **Approved**, Posted |
| Effect | Feeds the sheet and reports | **Approving it locks Machine and General cost** for the order |

What the sheet shows:

- **Cost Details:** every stage opens into its Material, Machine and General lines.
- **Summary:** for each stage, the cost components, the stage total, the rejection cost, and "stage + rejection".
- **Grand Total (incl. rejection)**, plus Order Qty, Measurement Qty and Excess / Shortage.
- **Export:** PDF view, PDF download and Excel download.

---

## 5. Example with sample data

**Order:** Royal Footwear, article Full Grain Buffalo, Tan. Wet End stage, **950 pieces** produced.

### Step 1: Material Cost (from Material Issue)

| Material | Amount (₹) |
|---|---|
| Chrome powder | 4,000 |
| Dye | 3,000 |
| **Total** | **7,000** |

### Step 2: Machine Cost (entered by the user)

| Machine | Total Cost (₹) | Per piece (÷ 950) |
|---|---|---|
| Drum 1 | 2,850 | 3.00 |
| Splitting Machine | 1,900 | 2.00 |
| **Total** | **4,750** | **5.00** |

### Step 3: General Cost (entered by the user)

| Cost category | Total Cost (₹) | Per piece (÷ 950) |
|---|---|---|
| Electricity | 1,425 | 1.50 |
| Labour | 1,900 | 2.00 |
| **Total** | **3,325** | **3.50** |

### Step 4: Standard Cost Sheet for the Wet End stage

| Cost component | Amount (₹) | Per piece (÷ 950) |
|---|---|---|
| Material Cost | 7,000 | 7.37 |
| Machine Cost | 4,750 | 5.00 |
| General Cost | 3,325 | 3.50 |
| **Total** | **15,075** | **15.87** |

The sheet then adds the cost of rejected pieces, shows the grand total across all stages, and gives the cost per sq.ft. The manager sets the status to **Approved** and saves. From then on the Machine Cost (₹4,750) and General Cost (₹3,325) entries for this order cannot be edited or deleted.

All figures are made-up sample data. The sheet's own per-piece figures use each stage's planned quantity and may differ slightly from the simple division shown here.

---

## 6. Which one do I use?

| I want to record… | Use |
|---|---|
| Cost of running the Drum, Splitting or Buffing machines | **Machine Cost** |
| Electricity, water, labour or other overhead | **General Cost** |
| Chemicals or raw material | **Material Issue** (counts as Material Cost) |
| The full cost of an order, with rejection | **Standard Cost Sheet** |
| To freeze the costs of an order | Set the Standard Cost Sheet to **Approved** |

---

## 7. Things to remember

- If a cost item does not appear in Machine Cost, check its group in **Cost Component**. Only "Wet End Machines" and "Finishing Machines" show there.
- The same item cannot appear in both screens, because the lists are opposites.
- You enter Machine and General cost **before** the Standard Cost Sheet. The sheet reads them and does not ask you to retype them.
- After the sheet is Approved, a correction needs the sheet status to be changed first.
