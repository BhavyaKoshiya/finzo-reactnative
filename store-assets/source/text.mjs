// Everything that differs between the two sets. Numbers come from the app's own screens in cap/<set>/.
export const sets = {
  main: {
    symbol: '$', symbolIcon: 'currency-usd',
    titles: [
      ['Pay $10,000 extra,', 'Save $36,984', 112], ['Add $200 a month,', '5 Years Sooner', 112], ['All your loans', 'In One Place', 136], ['Finish sooner or', 'Pay Less Monthly', 96],
      ['Payment due? Get', 'A Reminder', 146], ['Know your', 'Payoff Date', 140], ['Every loan', 'Calculator', 146], ['No sign-up.', 'Stays Private', 128],
    ],
    save: ['28 months sooner', 'Same monthly payment'], extra: ['$64,932', 'Less interest'], extraPill: '+$200 a month',
    loans: ['Home', 'Car', 'Education'], choice: ['Finish sooner', 'Lower payment'], due: ['Due in 3 days', 'My Home Loan'],
    payoff: ['Oct 2051', 'Estimated payoff'], tools: [['home', 'Home'], ['car', 'Car'], ['account', 'Personal'], ['briefcase', 'Business']],
    feature: { title: ['Plan your loan', 'Down to $0'], card: ['$36,984', 'Interest saved'], pills: [['cash-plus', 'Extra payments'], ['bell', 'Reminders'], ['calendar-check', 'Payoff date']] },
  },
  india: {
    symbol: '₹', symbolIcon: 'currency-inr',
    titles: [
      ['Prepay ₹1 lakh,', 'Save ₹2.88 Lakh', 104], ['Add ₹5,000 a month,', '4 Years Sooner', 112], ['All your loans', 'In One Place', 136], ['Reduce EMI or', 'Reduce Tenure?', 104],
      ['EMI due? Get', 'A Reminder', 146], ['Know your', 'Debt-Free Date', 112], ['EMI, SIP, FD, GST', 'Calculators', 138], ['No sign-up.', 'Stays Private', 128],
    ],
    save: ['13 months sooner', 'Same EMI'], extra: ['₹8.06 lakh', 'Less interest'], extraPill: '+₹5,000 a month',
    loans: ['Home loan', 'Car loan', 'Education loan'], choice: ['Reduce tenure', 'Reduce EMI'], due: ['EMI due in 3 days', 'My Home Loan'],
    payoff: ['Apr 2043', 'Estimated payoff'], tools: [['home', 'EMI'], ['chart-line', 'SIP'], ['piggy-bank', 'FD'], ['receipt-text', 'GST']],
    feature: { title: ['Plan your loan', 'Down to ₹0'], card: ['₹2.88 lakh', 'Interest saved'], pills: [['cash-plus', 'Part payment'], ['bell', 'EMI reminders'], ['calendar-check', 'Debt-free date']] },
  },
};
export const names = ['1-save', '2-sooner', '3-all-loans', '4-choose', '5-reminder', '6-payoff', '7-calculators', '8-private'];
