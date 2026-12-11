# Acme Corporation – company profile

Acme Corporation GmbH is an automotive supplier with its head office in Munich and one plant in Hamburg (PLT-HAM). The plant assembles electric coolant pumps for cars. Acme makes no parts itself: it buys all 12 parts from 6 suppliers in 5 countries.

## Products

| Product | Name | In series since | Pumps per week (plan) | Line |
|---|---|---|---|---|
| FG-ECP-12 | Electric Coolant Pump ECP-12 (12 V, 80 W) | 2019-03-04 | 9,000 | L1 |
| FG-ECP-48 | Electric Coolant Pump ECP-48 (48 V, 400 W) | 2022-09-05 | 24,000 | L2-L3 |
| FG-ECP-HV | Electric Coolant Pump ECP-HV (400/800 V, 1 kW) | 2026-06-29 | 3,600 | HV cell |

## The plant

- Assembly runs Monday to Friday in two shifts, 06:00 to 22:00. Receiving also works on Saturday.
- A pump leaves the line complete: labelled, with its leaflet, in its shipping carton. A missing part of any kind stops the line that needs it.
- Stock is planned in production days of cover at the weekly plan. The figures in SAP are book stock.

## Procurement

- The procurement team sits in Munich. `acme/context/org_chart_procurement.pdf` shows who reports to whom, `approval_policy_PP-07.pdf` who may approve what, and `contacts.csv` lists everyone with an email address.
- SAP holds the purchase orders, goods receipts and stock. There are two purchase-order exports because the interface changed in mid-2025.
- What procurement knows about a supplier is mostly on paper: contracts, order confirmations, delivery notes, notices. Each supplier has its own folder. Some of it exists only as a scan.
- Suppliers write in their own language.
- Open shipments are tracked by logistics in a shared spreadsheet, next to the carrier data.
- Delivery notes are scanned by receiving in Hamburg. Receiving books what is on the paper.
- The Category Lead for Castings left in the summer. The position is open.

## Who answers

Every supplier folder has a contact address in `profile.csv`, and the suppliers answer email. At Acme these people answer email from project teams:

- Dr. Maren Vogt, Head of Procurement
- Felix Brunner, Senior Buyer (Electronics)
- Raj Patel, Logistics Planner
- Nils Berger, IT & Systems Lead (Procurement)
- Clara Weiss, Quality & Compliance Manager

The other people in `contacts.csv` do not answer questions from project teams.

## The data

One folder per supplier under `suppliers/`, Acme's own data under `acme/`: master data, two years of SAP exports, delivery-note scans from receiving, context documents and what logistics keeps. It is the data as Acme works with it every day.
