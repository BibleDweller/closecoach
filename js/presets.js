/* Sales types: terms, comp plan defaults, pipeline, quote template, drills.
   Comp numbers are starting points the rep edits to match their own plan. */
(function () {
  const CC = window.CC;

  const GENERIC = {
    scenarios: [
      { id: 'g-cold', title: 'Cold open', level: 'Medium', setting: 'First conversation. They did not expect to hear from you.', persona: 'A busy decision maker, polite but guarded', goal: 'Earn a real conversation and book a next step.', opener: "I've only got a minute. What's this about?", concerns: ["We're happy with what we have now.", 'How much does it cost?', "Send me something and I'll take a look."], hold: "I'll think about it and get back to you." },
      { id: 'g-price', title: 'Price objection at the close', level: 'Hard', setting: 'You have presented and the buyer likes it.', persona: 'A careful buyer comparing you with a cheaper option', goal: 'Defend the value and get a commitment.', opener: "It looks good, but it's more than we wanted to spend.", concerns: ['Your competitor quoted us less.', 'Can you do anything on the price?', 'We might wait until next quarter.'], hold: 'Let me take it to the team and get back to you.' },
      { id: 'g-disc', title: 'Discovery meeting', level: 'Easy', setting: 'Scheduled first meeting. They reached out to you.', persona: 'An interested buyer with a real problem and no plan yet', goal: 'Uncover the need, what it costs them and who decides.', opener: 'Thanks for coming in. So tell me what you do.', concerns: ["We tried something like this before and it didn't work.", "I'm not the only one who decides.", 'What makes you different?'], hold: 'This is helpful. Let me think about next steps.' }
    ],
    objections: [
      { id: 'g1', text: "We're not interested.", tactic: 'Agree, then ask one qualifying question', answer: "That's fair. Most people aren't until they see whether it fits. Can I ask one question to find out if it's even worth a conversation?" },
      { id: 'g2', text: "It's too expensive.", tactic: 'Compare against the cost of the problem', answer: 'Compared to what? Let\'s look at what the problem costs you today, then decide together if this is worth it.' },
      { id: 'g3', text: 'Send me some information.', tactic: 'Make the send specific', answer: 'Happy to. What would you want that information to answer, so I send the right thing and not a generic brochure?' },
      { id: 'g4', text: 'I need to think about it.', tactic: 'Isolate the real concern', answer: 'Of course. Which part do you want to think through: the fit, the price or the timing? Let\'s talk it over while it\'s fresh.' },
      { id: 'g5', text: "We're happy with our current provider.", tactic: 'Find the gap', answer: "Good to hear. If you could change one thing about them, what would it be?" },
      { id: 'g6', text: 'I need to talk to my partner.', tactic: 'Agree, then include the other person', answer: 'Makes sense. What will they ask first? Let\'s get you that answer now and set a time with both of you.' },
      { id: 'g7', text: "Now isn't a good time.", tactic: 'Ask for the trigger', answer: 'Understood. When would be, and what changes between now and then?' },
      { id: 'g8', text: 'Your competitor is cheaper.', tactic: 'Compare scope side by side', answer: "They might be. Let's compare what's included side by side. If they're the better fit, I'll tell you." }
    ]
  };

  const P = [
    {
      id: 'solar', name: 'Residential solar', blurb: 'Door-to-door and in-home solar.', paidOn: 'Price per watt over redline',
      terms: { deal: 'Sale', deals: 'Sales', customer: 'Homeowner', customers: 'Homeowners', won: 'Signed' },
      activity: [{ k: 'doors', l: 'Doors knocked' }, { k: 'convos', l: 'Conversations' }, { k: 'appts', l: 'Appointments set' }, { k: 'sits', l: 'Sits' }],
      comp: {
        period: 'month', quota: 6, basis: 'count', base: 0, draw: 0,
        tiers: [{ at: 100, mult: 1.25 }],
        bonuses: [{ at: 5, amount: 1000, basis: 'count' }, { at: 10, amount: 2500, basis: 'count' }],
        products: [
          { id: 'sys', name: 'Solar system', pay: 'over_base', rate: 2.8, price: 3.4, qty: 7200, unit: 'W' },
          { id: 'batt', name: 'Battery storage', pay: 'flat', rate: 750, price: 12000, qty: 1, unit: 'battery' },
          { id: 'mpu', name: 'Main panel upgrade', pay: 'flat', rate: 150, price: 2800, qty: 1, unit: 'upgrade' }
        ]
      },
      stages: ['Appointment set', 'Site survey', 'Proposal', 'Financing'],
      leadStatuses: ['New', 'Callback', 'Appointment set', 'Not home', 'Not interested'],
      leadSources: ['Door knock', 'Referral', 'Event', 'Online', 'Self-generated'],
      quote: { title: 'Solar proposal', valid: 14, terms: 'System size is confirmed at the site survey. Pricing assumes no roof or electrical work unless listed. Utility rates and incentives can change.' },
      scenarios: [
        { id: 'so-door', title: 'Cold knock at the door', level: 'Medium', setting: 'Saturday, 11am. A homeowner opens the door holding a coffee, dog barking behind them.', persona: 'Mike, 46, pays about $240 a month for power and has had three solar reps this year', goal: 'Get a real conversation going and set an appointment with both homeowners.', opener: "Hey, if this is about solar, we're not interested.", concerns: ["Every one of you says I'll save money. My buddy's bill went up after he got panels.", "My wife handles the bills. I'm not deciding anything on the porch.", "How long is this going to take? I've got stuff to do today."], hold: "Look, leave me something and I'll think about it." },
        { id: 'so-table', title: 'Kitchen table proposal', level: 'Hard', setting: 'Evening appointment. Both homeowners are at the table and the proposal is on screen.', persona: 'Linda and Ray, early 60s, retired, careful with money and nervous about debt', goal: 'Walk through the proposal and get the agreement signed tonight.', opener: 'Before you start, how much is this whole thing going to cost us?', concerns: ["We're retired. I don't love the idea of a 25-year loan at our age.", 'What happens if we sell the house? Does the buyer have to take this on?', 'The last company quoted us less per watt.'], hold: 'It sounds good. We just want to sleep on it.' },
        { id: 'so-spouse', title: 'Only one homeowner showed up', level: 'Medium', setting: 'Scheduled appointment, but only one homeowner is home.', persona: 'Jasmine, 38, asked good questions on the phone; her husband handles big purchases', goal: 'Build enough value that Jasmine gets her husband on the phone or rebooks with both of them this week.', opener: "Hi! Heads up, my husband got called into work, so it's just me today.", concerns: ["Honestly, I like it, but I can't sign anything without him.", "He's going to ask about the roof. It's about 14 years old.", "Can you just email me the numbers and we'll look at them?"], hold: "I'll show him tonight and let you know." }
      ],
      objections: [
        { id: 'so1', text: "We're not interested.", tactic: 'Pattern interrupt, then a low-stakes question', answer: "Totally fair, most people aren't until they see their own numbers. Quick question so I don't waste your time: is your power bill closer to $100 or $300 a month?" },
        { id: 'so2', text: 'I need to talk to my spouse.', tactic: 'Agree, then make it easy to include them', answer: "You should, it's a decision for both of you. What do you think they'll ask first? Let's answer that now, then find an evening this week when you're both home." },
        { id: 'so3', text: "My neighbor's bill didn't go down after they went solar.", tactic: 'Get specific, then separate their case from yours', answer: 'That happens when a system is undersized or usage changes, like a new EV or a pool. I size yours from 12 months of your actual usage, so you see the offset before you commit.' },
        { id: 'so4', text: 'What if we move in a few years?', tactic: 'Reframe as a home value question', answer: "Good to ask now. An owned system stays with the house and buyers see a lower utility bill; a loan can be paid off at closing. Which setup would you want?" },
        { id: 'so5', text: "We're going to wait for prices to come down.", tactic: 'Show the cost of waiting', answer: 'Panel prices have flattened, but you keep paying the utility every month you wait. Want to see the next 12 months of bills next to a payment that stays fixed?' },
        { id: 'so6', text: "I don't want a lien on my house.", tactic: 'Clarify the facts calmly', answer: "Makes sense to ask. Many solar loans file a fixture filing on the equipment, not a mortgage on the home. I'll show you this lender's exact paperwork so you can read it before deciding." },
        { id: 'so7', text: 'Our roof is old.', tactic: 'Turn it into a reason to plan now', answer: "Good catch. If the roof needs work in the next few years, it's cheaper to do it before panels go on. We'll check it at the site survey and price both options." },
        { id: 'so8', text: 'How do I know your company will be around in 10 years?', tactic: 'Separate installer, manufacturer and warranty', answer: "Fair worry. The panels and inverter carry manufacturer warranties that don't depend on us, and I'll show you who backs the workmanship warranty. What would you need to see to feel confident?" }
      ]
    },
    {
      id: 'pest', name: 'Pest control', blurb: 'Door-to-door summer sales and recurring service plans.', paidOn: 'Percent of first-year contract',
      terms: { deal: 'Account', deals: 'Accounts', customer: 'Homeowner', customers: 'Homeowners', won: 'Serviced' },
      activity: [{ k: 'doors', l: 'Doors knocked' }, { k: 'contacts', l: 'Contacts' }, { k: 'pitches', l: 'Full pitches' }, { k: 'callbacks', l: 'Callbacks set' }],
      comp: {
        period: 'month', quota: 60, basis: 'count', base: 0, draw: 0,
        tiers: [{ at: 100, mult: 1.2 }],
        bonuses: [{ at: 80, amount: 750, basis: 'count' }],
        products: [
          { id: 'qtr', name: 'Quarterly pest plan', pay: 'pct', rate: 30, price: 45, qty: 1, unit: 'plan', recurring: true },
          { id: 'mo', name: 'Monthly pest plan', pay: 'pct', rate: 30, price: 59, qty: 1, unit: 'plan', recurring: true },
          { id: 'mosq', name: 'Mosquito add-on', pay: 'flat', rate: 40, price: 39, qty: 1, unit: 'add-on', recurring: true },
          { id: 'term', name: 'Termite inspection', pay: 'flat', rate: 25, price: 95, qty: 1, unit: 'inspection' }
        ]
      },
      stages: ['Pitched', 'Callback', 'Signed'],
      leadStatuses: ['Not home', 'Callback', 'Pitched', 'Has a provider', 'Not interested'],
      leadSources: ['Door knock', 'Neighbor referral', 'Callback sheet', 'Online'],
      quote: { title: 'Service agreement', valid: 7, terms: 'Initial service clears active activity inside and out. Recurring service renews the exterior barrier. Free re-service between visits if pests return.' },
      scenarios: [
        { id: 'pe-have', title: 'Door knock: "We already have someone"', level: 'Medium', setting: 'Tuesday afternoon in a newer subdivision. Two neighbors on this street signed up last week.', persona: 'Karen, 52, pays another company quarterly but keeps seeing spiders on the porch', goal: 'Find a gap in her current service and get her switched today.', opener: 'Oh, we already have a pest company, thanks.', concerns: ["They come every quarter, so I don't see why I'd switch.", "Is there a cancellation fee? I don't want to get stuck in a contract.", "How much is it? Ours is about $120 a visit."], hold: 'Let me call my current company first and see what they say.' },
        { id: 'pe-rent', title: 'Renter at the door', level: 'Easy', setting: 'A duplex. A tenant answers.', persona: 'Devon, 29, renting, sees roaches in the kitchen now and then', goal: 'Find out who decides and get Devon set up or the landlord on board.', opener: 'I just rent here, man.', concerns: ["My landlord's supposed to take care of bugs, I think.", "I'm only on a 12-month lease.", 'How much would it even be?'], hold: 'Let me text my landlord about it.' },
        { id: 'pe-diy', title: 'The do-it-yourselfer', level: 'Hard', setting: 'Early evening. The husband answers, garage open, sprayer on the shelf.', persona: 'Greg, 44, sprays his own store-bought product and is proud of it', goal: 'Show value over DIY without insulting him and get a yes.', opener: 'I spray it myself. Works fine.', concerns: ['The stuff from the hardware store costs me forty bucks a year. You\'re way more than that.', "I don't want chemicals around my kids and the dog.", "We don't really have bugs anyway."], hold: "Maybe next summer. I'll think about it." }
      ],
      objections: [
        { id: 'pe1', text: 'We already have a pest guy.', tactic: 'Compliment, then find the gap', answer: "Good, that means you take it seriously. How's it going, are you still seeing spiders or ants between visits? We're already servicing four of your neighbors, so I can cover the gaps on the same schedule." },
        { id: 'pe2', text: 'We do it ourselves.', tactic: 'Respect the effort, show what DIY misses', answer: 'Nice, people who spray themselves usually know what they\'re doing. Where we help is what store products don\'t reach: eaves, weep holes and a barrier renewed on schedule. Want me to show you on your house?' },
        { id: 'pe3', text: "We don't have bugs.", tactic: 'Make it about prevention', answer: "That's the goal, and it's easier to keep it that way than to fix it later. When did you last knock a web off the eaves?" },
        { id: 'pe4', text: "It's too expensive.", tactic: 'Break it down and compare', answer: 'I hear you. It works out to under two dollars a day, and the first service clears what\'s there now. What were you expecting it to be?' },
        { id: 'pe5', text: "I'm renting.", tactic: 'Find the decision maker', answer: 'No problem, plenty of renters on this street have us. Is pest control in your lease, or would you be paying for it yourself?' },
        { id: 'pe6', text: 'Can you just leave a card?', tactic: 'Agree, then ask one question', answer: 'Sure. So I leave the right info: is it more spiders, ants, or something else you\'d want handled?' },
        { id: 'pe7', text: "I don't sign anything at the door.", tactic: 'Lower the risk with transparency', answer: "Good rule. Let's read the agreement together right here so you know exactly what it says and how to cancel. If anything in it bothers you, I'll head out." },
        { id: 'pe8', text: "We're moving soon.", tactic: 'Qualify the timeline', answer: "When's the move? If it's a couple of months out, you'll want the house clean for showings. Let's check how the agreement handles a move." }
      ]
    },
    {
      id: 'security', name: 'Home security', blurb: 'Alarm and smart home systems with monitoring.', paidOn: 'Multiple of monthly monitoring',
      terms: { deal: 'Account', deals: 'Accounts', customer: 'Homeowner', customers: 'Homeowners', won: 'Installed' },
      activity: [{ k: 'doors', l: 'Doors knocked' }, { k: 'contacts', l: 'Contacts' }, { k: 'demos', l: 'Demos' }, { k: 'credit', l: 'Credit checks' }],
      comp: {
        period: 'month', quota: 25, basis: 'count', base: 0, draw: 0,
        tiers: [{ at: 100, mult: 1.25 }, { at: 150, mult: 1.5 }],
        bonuses: [],
        products: [
          { id: 'mon', name: 'Monitoring package', pay: 'multiple', rate: 5, price: 54.99, qty: 1, unit: 'account', recurring: true },
          { id: 'cam', name: 'Outdoor camera', pay: 'flat', rate: 50, price: 199, qty: 1, unit: 'camera' },
          { id: 'lock', name: 'Smart lock', pay: 'flat', rate: 25, price: 249, qty: 1, unit: 'lock' }
        ]
      },
      stages: ['Pitched', 'Credit check', 'Install scheduled'],
      leadStatuses: ['Not home', 'Callback', 'Interested', 'Credit check', 'Not interested'],
      leadSources: ['Door knock', 'Referral', 'Inbound call', 'Event'],
      quote: { title: 'System proposal', valid: 7, terms: 'Includes professional installation and 24/7 monitoring. Equipment stays with the home.' },
      scenarios: [
        { id: 'se-safe', title: 'Door knock: "We feel safe here"', level: 'Medium', setting: 'Quiet cul-de-sac, mid-afternoon. A package sits on a porch two doors down.', persona: 'Tom, 58, has lived here 20 years and owns a doorbell camera', goal: 'Uncover a real reason to protect the home and schedule an install.', opener: "We've never had a problem around here.", concerns: ["I've got a doorbell camera already. What more do I need?", "I'm not signing some three-year contract.", "What's the monthly on this?"], hold: 'Let me talk to my wife about it.' },
        { id: 'se-family', title: 'Young family on a budget', level: 'Easy', setting: 'Starter home, toys in the yard.', persona: 'Ashley, 31, two kids, husband travels for work', goal: 'Connect the system to her peace of mind and close today.', opener: 'Is this one of those alarm things?', concerns: ['We just bought the house. Money is tight right now.', 'Will it go off every time the kids open a door?', 'What happens if we move?'], hold: 'It sounds good, I just need to look at our budget.' },
        { id: 'se-credit', title: 'Credit check hesitation', level: 'Hard', setting: 'Living room after the demo. It is time to run credit.', persona: 'Ron, 49, interested but embarrassed about his credit', goal: 'Keep his trust and get to an install.', opener: 'Wait, why do you need to run my credit?', concerns: ["My credit isn't great. I don't want a hard pull for nothing.", "Can't I just pay month to month?", 'This is more than I wanted to spend.'], hold: "Let's just do it another time." }
      ],
      objections: [
        { id: 'se1', text: 'We have a dog.', tactic: 'Agree, then show the gap', answer: "Dogs are a great deterrent. They can't call the fire department or alert you when you're away, though. Is your dog home alone during the day?" },
        { id: 'se2', text: 'Our neighborhood is safe.', tactic: 'Widen what protection means', answer: "It's a great area, and keeping it that way is the point. A lot of what we cover is fire, carbon monoxide and packages, not just break-ins." },
        { id: 'se3', text: 'I already have a doorbell camera.', tactic: 'Build on what they have', answer: 'Good start. A camera records what happened; monitoring sends someone while it\'s happening. We can tie your doorbell into the system so it\'s all in one app.' },
        { id: 'se4', text: 'Contracts are a scam.', tactic: 'Be transparent', answer: "I get why people feel that way. Let's read the agreement together right now, including the term and what happens if you move, so nothing surprises you." },
        { id: 'se5', text: 'The monthly is too expensive.', tactic: 'Break it down, then weigh it', answer: "Fair. Let's break it down per day and look at what's included. Then you decide if it's worth it for your family." },
        { id: 'se6', text: "I'll just install something myself.", tactic: 'Respect DIY, show the difference', answer: 'Plenty of people do. The difference is someone responding when you can\'t check your phone. Which matters more to you, the gear or the response?' },
        { id: 'se7', text: "My credit isn't great.", tactic: 'Reassure and lower the stakes', answer: "Thanks for telling me. Let's see what options there are before you decide anything. Nothing gets signed until you've seen the numbers." },
        { id: 'se8', text: 'I need to talk to my spouse.', tactic: 'Include them now', answer: "Of course. What will they want to know first? We can call them for two minutes now, or set a time tonight when you're both home." }
      ]
    },
    {
      id: 'roofing', name: 'Roofing & exteriors', blurb: 'Retail and insurance roofing, gutters and siding.', paidOn: 'Percent of contract or of gross profit',
      terms: { deal: 'Job', deals: 'Jobs', customer: 'Homeowner', customers: 'Homeowners', won: 'Completed' },
      activity: [{ k: 'doors', l: 'Doors knocked' }, { k: 'insp', l: 'Inspections' }, { k: 'est', l: 'Estimates given' }, { k: 'adj', l: 'Adjuster meetings' }],
      comp: {
        period: 'month', quota: 120000, basis: 'value', base: 0, draw: 0,
        tiers: [{ at: 100, mult: 1.25 }],
        bonuses: [{ at: 150, amount: 2000, basis: 'pct' }],
        products: [
          { id: 'retail', name: 'Roof replacement (retail)', pay: 'pct', rate: 8, price: 575, qty: 28, unit: 'sq' },
          { id: 'ins', name: 'Insurance roof', pay: 'pct', rate: 10, price: 600, qty: 30, unit: 'sq' },
          { id: 'gut', name: 'Seamless gutters', pay: 'pct', rate: 8, price: 14, qty: 160, unit: 'ft' },
          { id: 'side', name: 'Siding', pay: 'pct_gross', rate: 35, gm: 38, price: 9.5, qty: 1800, unit: 'sq ft' }
        ]
      },
      stages: ['Inspection', 'Estimate sent', 'Adjuster meeting', 'Contract signed'],
      leadStatuses: ['New', 'Inspection set', 'Estimate given', 'Waiting on insurance', 'Not interested'],
      leadSources: ['Storm canvass', 'Referral', 'Yard sign', 'Online', 'Home show'],
      quote: { title: 'Roofing estimate', valid: 30, terms: 'Includes tear-off, disposal, synthetic underlayment, ice and water shield at eaves and valleys, and a 10-year workmanship warranty. Decking replaced at the listed rate per sheet if needed.' },
      scenarios: [
        { id: 'ro-storm', title: 'After the hailstorm', level: 'Medium', setting: 'Two weeks after a hailstorm. You noticed dented gutters on this house.', persona: "Paul, 55, doesn't think his roof has any damage", goal: 'Get permission to inspect the roof and set the adjuster meeting.', opener: "The roof looks fine to me. It's not leaking.", concerns: ['Every roofer in town has knocked on my door this week.', "I don't want my insurance rates going up from a claim.", "How do I know you're not one of those storm chasers?"], hold: "Leave your card. I'll call if I notice anything." },
        { id: 'ro-three', title: 'Your bid is the highest', level: 'Hard', setting: 'Retail replacement. The homeowner has two other bids.', persona: 'Sandra, 47, organized, has a spreadsheet of three bids; yours is highest', goal: 'Win on value, not price, and sign the contract.', opener: 'So your number is about four thousand higher than the other two.', concerns: ["The other guys are using the same shingles, as far as I can tell.", 'Why would I pay more for the same roof?', 'Can you match their price?'], hold: 'I need a few days to compare everything.' },
        { id: 'ro-approved', title: 'Claim approved, picking a contractor', level: 'Easy', setting: 'The insurance claim was approved and the homeowners are choosing who does the job.', persona: 'Dave and Mia, 40s, relieved the claim went through', goal: 'Sign the contract and get the job on the schedule.', opener: 'The insurance came through, so now we\'re just picking who does it.', concerns: ['Can you cover our deductible somehow?', 'How long until you can start?', 'Will you upgrade us to the nicer shingles for the same price?'], hold: "We're meeting one more contractor tomorrow." }
      ],
      objections: [
        { id: 'ro1', text: 'I need three quotes.', tactic: 'Agree and arm them', answer: 'Smart, you should. Compare more than price: shingle line, underlayment, ventilation, tear-off versus overlay, and the workmanship warranty. Want my checklist so the bids are apples to apples?' },
        { id: 'ro2', text: 'Your price is higher than the other guy.', tactic: 'Unpack the difference', answer: "Let's lay the bids side by side. The gap is usually ventilation, ice and water shield, or the warranty. If the scope is truly the same, I'll tell you." },
        { id: 'ro3', text: 'The roof still looks fine.', tactic: "Show, don't tell", answer: 'From the ground it usually does. Hail bruising shows up on top. Let me take photos and you\'ll see exactly what I see, no charge.' },
        { id: 'ro4', text: 'Can you cover the deductible?', tactic: 'Stay ethical and redirect', answer: "I can't. In many states it's illegal and it puts your claim at risk. What I can do is make sure every damaged item is documented so the claim covers everything it should." },
        { id: 'ro5', text: "We'll do it next year.", tactic: 'Quantify the risk of waiting', answer: 'If the damage is from this storm, most policies have a deadline for filing. Let\'s at least document it now so you keep the option.' },
        { id: 'ro6', text: "I don't want my rates to go up.", tactic: 'Point to the right source', answer: "Good to think about. That depends on your insurer and your state, so ask your agent before filing. I'll give you the photos to bring to that call." },
        { id: 'ro7', text: "I'm waiting on my adjuster.", tactic: 'Offer to be there', answer: 'Perfect. Let me meet the adjuster with you. Contractors often spot items that get missed, and it saves you a second visit.' },
        { id: 'ro8', text: "How do I know you're not a storm chaser?", tactic: 'Prove local roots', answer: "Fair question. Here's our local address, our license number and jobs on nearby streets you can drive by. Who would you want to call for a reference?" }
      ]
    },
    {
      id: 'saas', name: 'B2B software', blurb: 'SaaS and subscription sales to businesses.', paidOn: 'Percent of annual contract value',
      terms: { deal: 'Deal', deals: 'Deals', customer: 'Account', customers: 'Accounts', won: 'Closed won' },
      activity: [{ k: 'dials', l: 'Dials' }, { k: 'connects', l: 'Connects' }, { k: 'meetings', l: 'Meetings booked' }, { k: 'demos', l: 'Demos held' }],
      comp: {
        period: 'quarter', quota: 180000, basis: 'value', base: 0, draw: 0,
        tiers: [{ at: 100, mult: 1.5 }, { at: 125, mult: 2 }],
        bonuses: [],
        products: [
          { id: 'new', name: 'New business (ACV)', pay: 'pct', rate: 10, price: 65, qty: 40, unit: 'seats', recurring: true },
          { id: 'exp', name: 'Expansion', pay: 'pct', rate: 7, price: 65, qty: 15, unit: 'seats', recurring: true },
          { id: 'impl', name: 'Implementation', pay: 'pct', rate: 3, price: 6000, qty: 1, unit: 'project' }
        ]
      },
      stages: ['Discovery', 'Demo', 'Proposal', 'Negotiation'],
      leadStatuses: ['New', 'Researching', 'Contacted', 'Meeting booked', 'Nurture'],
      leadSources: ['Outbound', 'Inbound demo request', 'Referral', 'Event', 'Partner'],
      quote: { title: 'Order form', valid: 30, terms: 'Subscription billed annually in advance. Twelve-month term from the start date. Prices exclude applicable taxes.' },
      scenarios: [
        { id: 'sa-cold', title: 'Cold call to a busy director', level: 'Hard', setting: 'Outbound call, 9:40am. She picked up on the second ring.', persona: 'Rachel, Director of Operations at a 200-person logistics company, between meetings', goal: 'Earn 30 seconds, find a pain point and book a discovery meeting.', opener: "This is Rachel. Who's this?", concerns: ["I'm about to jump into a meeting. What's this about?", 'We already use a system for that.', 'Just send me an email.'], hold: "Okay, send me something and I'll look." },
        { id: 'sa-disc', title: 'Discovery with a champion', level: 'Medium', setting: 'Booked 30-minute video call.', persona: 'Tyler, 34, team lead who found you online, likes the product, no budget authority', goal: 'Qualify the deal: pain, impact, decision process and timeline.', opener: "Thanks for making time. I've seen the website, so what do you want to know?", concerns: ['Budget is set by my VP, and planning happened last quarter.', 'We tried a tool like this two years ago and nobody used it.', "I don't know who else would need to sign off."], hold: 'Let me take this back to my VP and get back to you.' },
        { id: 'sa-proc', title: 'Negotiating with procurement', level: 'Hard', setting: 'Final call before quarter end. Procurement joined; your champion is on mute.', persona: 'Dana from procurement, measured on discount', goal: 'Protect price, trade concessions for terms and get a signature date.', opener: 'We like the solution, but we need you to come down 30 percent.', concerns: ['Your competitor is offering a lower per-seat price.', 'We need net-90 payment terms.', "We can't sign before the end of next month."], hold: "Send over your best and final and we'll review it." }
      ],
      objections: [
        { id: 'sa1', text: "We don't have budget.", tactic: 'Separate budget from priority', answer: 'Understood. If the problem we talked about costs more than this, where would the money usually come from, and who owns that decision?' },
        { id: 'sa2', text: 'Just send me some information.', tactic: 'Make the send useful', answer: "Happy to. So I don't send you a generic deck, what's the one problem you'd want it to address?" },
        { id: 'sa3', text: 'We already use a competitor.', tactic: 'Find the gap', answer: "Good, so you know the space. What do you wish it did better? If the answer is nothing, I'll leave you alone." },
        { id: 'sa4', text: "Now's not a good time.", tactic: 'Ask for the trigger', answer: 'Totally fair. When does this become a priority, and what would trigger it?' },
        { id: 'sa5', text: 'Your price is too high.', tactic: "Anchor to value and trade, don't cave", answer: "Compared to what? Let's go back to the cost of the problem you described. If the number has to change, what can change on your side: term, seat count or payment timing?" },
        { id: 'sa6', text: 'I need to run it by legal and procurement.', tactic: 'Map the process', answer: 'Of course. Walk me through how that usually goes and how long it takes, so we can plan back from your go-live date.' },
        { id: 'sa7', text: 'We built something in-house.', tactic: 'Probe cost of ownership', answer: 'Smart team. How much engineering time goes into maintaining it each quarter? That\'s usually where buying wins.' },
        { id: 'sa8', text: "What's the ROI?", tactic: 'Build the business case together', answer: "Let's build it with your numbers, not mine. How many hours a week does your team spend on this today, and what's an hour worth?" }
      ]
    },
    {
      id: 'auto', name: 'Auto sales', blurb: 'New and used vehicles at a dealership.', paidOn: 'Percent of front gross, with a mini',
      terms: { deal: 'Deal', deals: 'Deals', customer: 'Customer', customers: 'Customers', won: 'Delivered' },
      activity: [{ k: 'ups', l: 'Ups' }, { k: 'calls', l: 'Phone calls' }, { k: 'appts', l: 'Appointments' }, { k: 'drives', l: 'Test drives' }],
      comp: {
        period: 'month', quota: 14, basis: 'count', base: 0, draw: 0,
        tiers: [],
        bonuses: [{ at: 10, amount: 500, basis: 'count' }, { at: 15, amount: 1000, basis: 'count' }, { at: 20, amount: 2000, basis: 'count' }],
        products: [
          { id: 'new', name: 'New vehicle', pay: 'pct_gross', rate: 25, min: 150, gm: 5, price: 42000, qty: 1, unit: 'vehicle' },
          { id: 'used', name: 'Used vehicle', pay: 'pct_gross', rate: 25, min: 150, gm: 9, price: 27500, qty: 1, unit: 'vehicle' },
          { id: 'svc', name: 'Service contract spiff', pay: 'flat', rate: 50, price: 2200, qty: 1, unit: 'contract' }
        ]
      },
      stages: ['Up', 'Test drive', 'Negotiating', 'F&I'],
      leadStatuses: ['New', 'Contacted', 'Appointment set', 'Be-back', 'Lost'],
      leadSources: ['Walk-in', 'Internet lead', 'Phone up', 'Referral', 'Service drive'],
      quote: { title: 'Vehicle worksheet', valid: 3, terms: 'Price excludes tax, title and registration unless listed. Trade value subject to final inspection. Rebates subject to eligibility.' },
      scenarios: [
        { id: 'au-look', title: '"Just looking" on the lot', level: 'Easy', setting: 'Saturday afternoon. A couple is walking the used lot.', persona: 'Chris and Jamie, late 20s, first baby on the way, their sedan is too small', goal: 'Build rapport, find the right vehicle and get a test drive.', opener: "We're just looking right now, thanks.", concerns: ["We're not buying anything today.", 'We want to keep the payment under four hundred.', "We'll probably check out a couple other dealers too."], hold: "We'll come back next weekend." },
        { id: 'au-phone', title: 'Best price over the phone', level: 'Medium', setting: 'An internet lead calls about a specific SUV.', persona: 'Melissa, 42, has done her research and wants your bottom line', goal: 'Set an appointment instead of quoting price over the phone.', opener: "What's your best out-the-door price on the gray one?", concerns: ["I don't want to come in and get the runaround.", 'Another dealer already emailed me a price.', "Just give me the number and I'll decide."], hold: "I'll think about it and call you back." },
        { id: 'au-trade', title: 'Trade-in standoff', level: 'Hard', setting: 'At the desk after the test drive. The trade appraisal came back low.', persona: 'Frank, 60, thinks his truck is worth $6,000 more than the appraisal', goal: 'Explain the trade value, hold gross and close the deal.', opener: "That's insulting. I can get way more for my truck than that.", concerns: ['The website said my truck is worth way more.', "I'll just sell it privately then.", "If you can't do better on the trade, I'm walking."], hold: 'I need to sleep on it.' }
      ],
      objections: [
        { id: 'au1', text: "I'm just looking.", tactic: 'Agree, then find the reason', answer: "Perfect, that's the best way to start. What got you looking? Is something about your current car not working anymore?" },
        { id: 'au2', text: "What's your best price?", tactic: 'Vehicle first, then numbers', answer: "I'll get you a great number. First let's make sure it's the right vehicle, because the best price on the wrong car is no deal. Which features have to be there?" },
        { id: 'au3', text: 'I want to think about it.', tactic: 'Isolate: vehicle, payment or trade', answer: "Of course. Which part do you want to think through: the vehicle, the payment or the trade? Let's look at that piece together while you're here." },
        { id: 'au4', text: 'The payment is too high.', tactic: 'Offer levers, let them choose', answer: "Let's fix that. We can change the term, the down payment or the trim. Which would you rather adjust?" },
        { id: 'au5', text: 'I can get it cheaper at another dealer.', tactic: 'Compare out-the-door', answer: "Could be. Let's compare out-the-door, fees and add-ons included. If theirs is truly lower on the same vehicle, I'll take it to my manager." },
        { id: 'au6', text: 'I need to talk to my spouse.', tactic: 'Bring them in now', answer: 'Absolutely. Want to call them now, or send a photo of the car and the numbers? I can ask my manager to hold it until tomorrow.' },
        { id: 'au7', text: 'I want more for my trade.', tactic: 'Show the math, ask for theirs', answer: 'Let me show you how we got there: auction results for the same year and miles, plus reconditioning. What number did you have in mind, and where did it come from?' },
        { id: 'au8', text: "I'm not buying today.", tactic: 'Trial close on conditions', answer: "No pressure. If the car, the payment and the trade all lined up, is there any reason you wouldn't take it home today?" }
      ]
    },
    {
      id: 'insurance', name: 'Insurance', blurb: 'Property, casualty and life policies.', paidOn: 'Percent of premium written',
      terms: { deal: 'Policy', deals: 'Policies', customer: 'Client', customers: 'Clients', won: 'Bound' },
      activity: [{ k: 'dials', l: 'Dials' }, { k: 'convos', l: 'Conversations' }, { k: 'quotes', l: 'Quotes given' }, { k: 'apps', l: 'Applications' }],
      comp: {
        period: 'month', quota: 25000, basis: 'value', base: 0, draw: 0,
        tiers: [{ at: 100, mult: 1.2 }],
        bonuses: [{ at: 20, amount: 500, basis: 'count' }],
        products: [
          { id: 'auto', name: 'Auto policy', pay: 'pct', rate: 10, price: 1650, qty: 1, unit: 'policy' },
          { id: 'home', name: 'Homeowners policy', pay: 'pct', rate: 12, price: 1900, qty: 1, unit: 'policy' },
          { id: 'life', name: 'Term life', pay: 'pct', rate: 60, price: 720, qty: 1, unit: 'policy' },
          { id: 'umb', name: 'Umbrella', pay: 'pct', rate: 10, price: 350, qty: 1, unit: 'policy' }
        ]
      },
      stages: ['Contacted', 'Coverage review', 'Quoted', 'Application'],
      leadStatuses: ['New', 'Contacted', 'Quoted', 'X-date set', 'Not interested'],
      leadSources: ['Web quote', 'Referral', 'Cross-sell', 'Cold call', 'Walk-in'],
      quote: { title: 'Coverage quote', valid: 30, terms: 'Annual premiums shown. Final premium depends on underwriting, driving records and property inspection.' },
      scenarios: [
        { id: 'in-price', title: 'Shopping on price', level: 'Medium', setting: 'Inbound call from a web quote request.', persona: 'Brian, 37, his renewal went up 22 percent and he wants the cheapest auto policy', goal: 'Review coverage before price and write the policy.', opener: "I just want the cheapest price you've got for my two cars.", concerns: ['The online companies are cheaper.', "I don't need all those extras.", 'Can you just email me a quote?'], hold: 'Let me compare it with the other quotes I got.' },
        { id: 'in-life', title: 'Life insurance at the kitchen table', level: 'Hard', setting: 'Home visit with a young family.', persona: 'Erin and Josh, early 30s, two kids, think life insurance is for later', goal: 'Help them see the gap and submit an application.', opener: "Honestly, we're young and healthy. Do we really need this now?", concerns: ['We have some coverage through my job.', "It's another bill and money's tight.", "I don't like thinking about this stuff."], hold: "Let's revisit this after the holidays." },
        { id: 'in-bundle', title: 'Cross-sell home to an auto client', level: 'Easy', setting: 'Annual review call with a current auto client.', persona: 'Patricia, 55, happy with her auto policy; her home is insured elsewhere', goal: 'Quote the home policy and bundle it.', opener: 'Sure, I have a few minutes. Is something changing with my policy?', concerns: ['My home insurance agent is a friend of the family.', 'Switching sounds like a lot of paperwork.', 'Would I actually save anything?'], hold: 'Let me think about whether I want to switch.' }
      ],
      objections: [
        { id: 'in1', text: 'I already have insurance.', tactic: 'Position as a second opinion', answer: 'Good, then this is a second opinion. When did someone last walk through your limits with you? Rates and needs change every year.' },
        { id: 'in2', text: "It's cheaper online.", tactic: 'Compare equal coverage', answer: "Sometimes it is. Let's compare the same limits and deductibles side by side. If theirs is better, I'll tell you." },
        { id: 'in3', text: 'I need to shop around.', tactic: 'Arm them to compare', answer: 'You should. So you compare apples to apples, here are the four things to check on every quote.' },
        { id: 'in4', text: "I don't need life insurance.", tactic: 'Ask the what-if', answer: 'Could be. If something happened to you tomorrow, how long could your family keep the house and their routine on what\'s left?' },
        { id: 'in5', text: "I can't afford it.", tactic: 'Build to a budget', answer: "Let's find a number that works. What monthly amount would feel comfortable? We'll build the coverage around that." },
        { id: 'in6', text: 'Just email me a quote.', tactic: 'Make the quote real', answer: 'Happy to. Two minutes now saves a pile of back-and-forth: let me confirm the drivers and coverages so it\'s a real quote, not an estimate.' },
        { id: 'in7', text: 'My agent is a family friend.', tactic: 'Respect loyalty, offer a check', answer: "That loyalty says a lot about you. I'm not asking you to switch, only to make sure you're covered. Would it hurt to see a second set of numbers?" },
        { id: 'in8', text: "I'll call you back.", tactic: 'Book it now', answer: "Sure. So it doesn't slip, let's put fifteen minutes on the calendar now. Thursday at 6 or Friday at noon?" }
      ]
    },
    {
      id: 'realestate', name: 'Real estate', blurb: 'Residential buyer and listing agents.', paidOn: 'Percent of sale price, after your split',
      terms: { deal: 'Deal', deals: 'Deals', customer: 'Client', customers: 'Clients', won: 'Closed' },
      activity: [{ k: 'calls', l: 'Calls' }, { k: 'convos', l: 'Conversations' }, { k: 'appts', l: 'Appointments' }, { k: 'showings', l: 'Showings' }],
      comp: {
        period: 'year', quota: 6000000, basis: 'value', base: 0, draw: 0,
        tiers: [],
        bonuses: [],
        products: [
          { id: 'buy', name: 'Buyer side', pay: 'pct', rate: 2.5, split: 70, price: 425000, qty: 1, unit: 'home' },
          { id: 'list', name: 'Listing side', pay: 'pct', rate: 2.5, split: 70, price: 450000, qty: 1, unit: 'home' },
          { id: 'lease', name: 'Rental lease', pay: 'flat', rate: 600, price: 2400, qty: 1, unit: 'lease' }
        ]
      },
      stages: ['Consultation', 'Touring or listing prep', 'Under contract', 'Clear to close'],
      leadStatuses: ['New', 'Nurture', 'Appointment set', 'Active client', 'Not ready'],
      leadSources: ['Sphere', 'Open house', 'Online', 'Referral', 'Expired listing', 'FSBO'],
      quote: { title: 'Net sheet', valid: 30, terms: 'Estimate only. Closing costs, prorations and payoff amounts are confirmed by the title company.' },
      scenarios: [
        { id: 're-list', title: 'Listing appointment against another agent', level: 'Hard', setting: "Listing presentation at the sellers' dining table.", persona: 'Carol and Jim, empty nesters, interviewing three agents; one promised a higher list price', goal: 'Win the listing at a realistic price and your full fee.', opener: 'The other agent thinks we can list at 520. What do you think?', concerns: ['Why should we pay your full commission when there are discount brokers?', "We're not in a hurry to sell.", 'We want to try it on our own for a few weeks first.'], hold: "We'll decide after the last agent comes by tomorrow." },
        { id: 're-buyer', title: 'Buyer agreement before touring', level: 'Medium', setting: 'First meeting with buyers who found you online.', persona: 'Sam and Alex, first-time buyers, nervous about fees', goal: 'Explain the buyer agreement and get it signed so you can start touring.', opener: 'Why do we have to sign something just to see a house?', concerns: ['How much is this going to cost us out of pocket?', "What if we don't like working with you?", "Can't we just call the listing agent directly?"], hold: 'Let us read it over this weekend.' },
        { id: 're-exp', title: 'Calling an expired listing', level: 'Medium', setting: "Phone call to a homeowner whose listing expired this morning.", persona: 'Mark, 50, frustrated; his house sat for 120 days', goal: 'Get a face-to-face appointment.', opener: "I've had ten agents call me today. What makes you different?", concerns: ['My last agent overpromised and the house didn\'t sell.', "I think I'm just going to take it off the market.", "The market's dead right now anyway."], hold: 'Call me in the spring.' }
      ],
      objections: [
        { id: 're1', text: "We'll sell it ourselves.", tactic: 'Respect it, then show the net', answer: "Some sellers do well that way. What's your plan for pricing, showings and negotiating with the buyer's agent? I can show you what we'd net you after fees." },
        { id: 're2', text: 'Another agent said they could list it higher.', tactic: 'Use comps, not opinions', answer: "I'd love to tell you a higher number too. Here are the three closest sales in the last 90 days. Overpricing is the fastest way to sit, then sell for less." },
        { id: 're3', text: 'Can you cut your commission?', tactic: 'Tie the fee to their outcome', answer: "If I can't hold my own fee, how will I hold your price? Let me show you what you get for it and how I'll net you more." },
        { id: 're4', text: 'Why do we have to sign a buyer agreement?', tactic: 'Explain plainly, read it together', answer: "It's required before we tour together now, and it spells out exactly what I do and how I'm paid. Let's read it together. Ask about any line." },
        { id: 're5', text: 'We want to wait for rates to drop.', tactic: 'Show both scenarios', answer: "That's a real option. When rates drop, buyers come back and prices often rise. Let's run your payment at today's rate and a lower one so you can see the trade-off." },
        { id: 're6', text: "We're interviewing other agents.", tactic: 'Find their criteria', answer: "Good, you should. What matters most in the agent you pick? I'll show you how I handle each of those." },
        { id: 're7', text: 'Zillow says my house is worth more.', tactic: 'Walk the comps', answer: "Online estimates can't see your kitchen or your street. Let's walk the recent sales together so the price is based on what buyers actually paid nearby." },
        { id: 're8', text: "We're not ready yet.", tactic: 'Plan the path to ready', answer: "Totally fine. What has to happen first? I'll put together a plan so you're ready when the timing's right." }
      ]
    },
    {
      id: 'retail', name: 'Retail', blurb: 'In-store sales on commission: products, add-ons and accessories.', paidOn: 'Percent of each sale, more on add-ons',
      terms: { deal: 'Sale', deals: 'Sales', customer: 'Customer', customers: 'Customers', won: 'Sold', quota: 'Goal' },
      activity: [{ k: 'helped', l: 'Customers helped' }, { k: 'demos', l: 'Demos' }, { k: 'offers', l: 'Add-ons offered' }, { k: 'follow', l: 'Follow-ups' }],
      categories: ['Product', 'Add-on', 'Accessory'],
      tally: true,
      comp: {
        period: 'month', quota: 40000, basis: 'value', base: 0, draw: 0, workDays: 5,
        pay: { freq: 'biweek' },
        tiers: [{ at: 100, mult: 1.25 }],
        bonuses: [],
        products: [
          { id: 'item', name: 'Product sale', cat: 'Product', pay: 'pct', rate: 3, price: 900, qty: 1, unit: 'item' },
          { id: 'plan', name: 'Protection plan', cat: 'Add-on', pay: 'pct', rate: 15, price: 180, qty: 1, unit: 'plan' },
          { id: 'acc', name: 'Accessory', cat: 'Accessory', pay: 'pct', rate: 8, price: 45, qty: 1, unit: 'item' },
          { id: 'card', name: 'Store card approval', cat: 'Add-on', pay: 'flat', rate: 10, price: 0, qty: 1, unit: 'approval' }
        ]
      },
      stages: ['Browsing', 'Demo', 'Deciding', 'On hold'],
      leadStatuses: ['New', 'Follow up', 'Waiting on stock', 'Bought elsewhere'],
      leadSources: ['Walk-in', 'Phone', 'Online', 'Referral', 'Repeat customer'],
      quote: { title: 'Price quote', valid: 7, terms: 'Prices are good through the date above while stock lasts. Delivery and installation are quoted separately unless listed.' },
      scenarios: [
        { id: 're-look', title: '"Just looking"', level: 'Easy', setting: 'Saturday afternoon, busy floor. A shopper is comparing two models side by side.', persona: 'Priya, 34, researched online and is wary of being upsold', goal: 'Turn "just looking" into a conversation, find the need and close on the right model.', opener: "I'm just looking, thanks.", concerns: ['I saw this cheaper online.', 'Do I really need the more expensive one?', 'I want to check one more store first.'], hold: "I'll probably come back this weekend." },
        { id: 're-addon', title: 'Offering the protection plan', level: 'Medium', setting: 'At the register. The customer has said yes to the main purchase.', persona: 'Marcus, 41, just bought a $1,200 laptop and wants to get going', goal: 'Offer the protection plan and an accessory without putting the sale at risk.', opener: "Great, let's just ring it up.", concerns: ['Those warranties are a rip-off.', 'It already comes with a manufacturer warranty.', "I'll just get a case online."], hold: 'Just the laptop, thanks.' },
        { id: 're-price', title: 'Price match pressure', level: 'Hard', setting: "Weekday evening. The customer shows you a competitor's price on their phone.", persona: 'Denise, 52, knows exactly what she wants and wants the lowest price', goal: 'Hold the value, use what you can offer and close today.', opener: 'The store across town has this for $150 less. Can you match it?', concerns: ["If you can't match it, I'll just order it from them.", 'What else can you throw in?', 'Why is yours more expensive?'], hold: "I'll think about it and maybe order online." }
      ],
      objections: [
        { id: 're1', text: "I'm just looking.", tactic: 'Agree, then ask about the use', answer: 'Perfect, take your time. So I can point you to the right ones, what will you mostly use it for?' },
        { id: 're2', text: 'I can get it cheaper online.', tactic: 'Compare the whole purchase', answer: "You might. Let's compare the whole thing: setup, returns, and someone here to help if it breaks. If it's still cheaper, I'll tell you." },
        { id: 're3', text: "I don't need the protection plan.", tactic: 'Ask what a repair would cost', answer: "Most people don't, until something breaks. What would a repair or a replacement cost you out of pocket? The plan covers that for a small part of it." },
        { id: 're4', text: 'I need to ask my partner.', tactic: 'Include them now', answer: 'Makes sense. Want to call or video them? I can show them both options while you are here.' },
        { id: 're5', text: "I'll come back later.", tactic: 'Find out what is holding them', answer: "Sure. Is it the price, the model or the timing? If it's stock or this week's price, I'd hate for you to miss it." },
        { id: 're6', text: "That's more than I wanted to spend.", tactic: 'Find the budget, then show the best fit', answer: 'Thanks for telling me. What did you have in mind? Let me show you the best one at that price and what you would give up.' },
        { id: 're7', text: 'Can you do any better on the price?', tactic: 'Trade instead of discounting', answer: 'Let me see what I can do. If I can include setup or an accessory, would you take it home today?' },
        { id: 're8', text: "I'll get the accessories somewhere else.", tactic: 'Show fit and convenience', answer: 'You can. These are made for this model and you will have them before you leave. Want me to set it up so it is ready to use?' }
      ]
    },
    {
      id: 'custom', name: 'Something else', blurb: 'Set up your own products, stages and pay.', paidOn: 'Whatever your plan says',
      terms: { deal: 'Deal', deals: 'Deals', customer: 'Customer', customers: 'Customers', won: 'Closed' },
      activity: [{ k: 'calls', l: 'Calls' }, { k: 'convos', l: 'Conversations' }, { k: 'meetings', l: 'Meetings' }, { k: 'proposals', l: 'Proposals' }],
      comp: {
        period: 'month', quota: 50000, basis: 'value', base: 0, draw: 0,
        tiers: [{ at: 100, mult: 1.5 }],
        bonuses: [],
        products: [{ id: 'std', name: 'Standard sale', pay: 'pct', rate: 10, price: 5000, qty: 1, unit: 'sale' }]
      },
      stages: ['Prospect', 'Qualified', 'Proposal', 'Negotiation'],
      leadStatuses: ['New', 'Contacted', 'Qualified', 'Nurture', 'Not a fit'],
      leadSources: ['Referral', 'Outbound', 'Inbound', 'Event', 'Online'],
      quote: { title: 'Quote', valid: 30, terms: 'Prices valid until the date above. Payment due on acceptance unless agreed otherwise.' },
      scenarios: GENERIC.scenarios,
      objections: GENERIC.objections
    }
  ];

  CC.PRESETS = P;
  CC.GENERIC = GENERIC;
  CC.preset = id => P.find(p => p.id === id) || P[P.length - 1];

  CC.PAY = {
    flat: { l: 'Flat per sale', rate: 'Amount', sym: '$' },
    pct: { l: '% of sale price', rate: 'Rate', sym: '%' },
    pct_gross: { l: '% of gross profit', rate: 'Rate', sym: '%' },
    per_unit: { l: 'Per unit sold', rate: 'Per unit', sym: '$' },
    multiple: { l: 'Multiple of monthly', rate: 'Multiple', sym: '×' },
    over_base: { l: 'Over redline', rate: 'Redline per unit', sym: '$' }
  };

  CC.CURRENCIES = ['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'MXN', 'INR', 'ZAR', 'BRL', 'PHP'];

  /* Fill in plan fields added over time so older saved plans keep working */
  CC.normComp = c => {
    c.hasDraw = c.hasDraw != null ? !!c.hasDraw : CC.n(c.draw) > 0;
    if (c.daily == null) c.daily = 0;
    if (!c.workDays) c.workDays = 5;
    const pay = c.pay || {};
    const freq = ['week', 'biweek', 'semimonth', 'month'].includes(pay.freq) ? pay.freq : 'month';
    c.pay = { freq, weekday: pay.weekday != null ? +pay.weekday : 5, last: pay.last || '', lag: pay.lag ? 1 : 0 };
    (c.products || []).forEach(p => { if (p.cat == null) p.cat = ''; });
    return c;
  };

  /* Build a fresh profile from a preset */
  CC.profileFrom = (presetId, keep = {}) => {
    const p = CC.preset(presetId);
    return {
      typeId: p.id,
      name: keep.name || '', company: keep.company || '', currency: keep.currency || 'USD',
      terms: CC.clone(p.terms),
      comp: CC.normComp(CC.clone(p.comp)),
      tally: !!p.tally,
      stages: [...p.stages],
      leadStatuses: [...p.leadStatuses],
      leadSources: [...p.leadSources],
      activity: CC.clone(p.activity),
      quote: { logo: '', ...CC.clone(p.quote) },
      customScenarios: keep.customScenarios || [],
      customObjections: keep.customObjections || [],
      reps: keep.reps || {},
      quoteSeq: keep.quoteSeq || 1001,
      created: keep.created || Date.now()
    };
  };

  CC.scenarios = () => {
    const pr = CC.state.profile;
    return [...CC.preset(pr.typeId).scenarios, ...(pr.customScenarios || [])];
  };
  CC.objections = () => {
    const pr = CC.state.profile;
    return [...CC.preset(pr.typeId).objections, ...(pr.customObjections || [])];
  };
})();
