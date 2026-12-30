# Answers to the reports

## Adam: the client file from Zurich

You can now import the file exactly as Zurich sends it; you do not have to edit anything. In Switzerland, Excel puts semicolons
between the fields where London's puts commas. Our import only knew commas, so every line looked wrong to it. It now
recognises both by itself, and London's files work as before.

One thing to pass on to Zurich: in Excel they should save as **"CSV UTF-8"**, not plain "CSV". Plain "CSV" can spoil
letters like the ü in Zürich. If that happens, the import tells you which lines have unreadable characters and imports
nothing, so no wrong names get in.

## Sami: "cafe zoe" finds nothing

You were right, and it is fixed. The search took é and e for different letters. Now "cafe zoe" finds Café Zoë Holding and "Muller"
finds Müller & Söhne with its cases, and typing the accents still works. The same goes for the list of clients, for
choosing the client in a new request, and for the file you download.

"Mueller" with "ue" still does not find Müller, because that is a different spelling.

## Nora: the limit of Tidewater

This is not a fault, so we have not changed it, and I am sorry that this does not get your trade out. Tidewater sees us as one
firm: its limit of GBP 3,000,000 applies to the open cases of **both teams together**. You see only your own team's
cases, so your count of one case for 400,000 is right, but it is not all that counts. Letting the trade through would take
us over what Tidewater accepts from us.

What you can do now:

- Try a smaller amount. "Find desks" tells you at once whether it still fits (Tidewater takes 50,000 and more).
- Ask the client whether another currency would do. The limit applies to each currency separately, and other desks trade euros and
  dollars; Tidewater is the only one that takes pounds.
- Ask the approvers of both teams whether open pound cases with Tidewater are done and only have to be settled, or are no
  longer needed and can be cancelled. Each one makes room immediately.

The message did not tell you that both teams count. Now it does.
