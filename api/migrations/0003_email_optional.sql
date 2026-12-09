-- Email is optional: many registrants are elderly. A registration made with one still needs it to edit or cancel.
alter table registrations alter column email drop not null;
