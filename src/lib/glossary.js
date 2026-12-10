// Plain-language definitions shown in (i) tooltips.
export const GLOSSARY = {
  risk: 'Estimated delay risk: the model’s uncalibrated score, made 24 hours before departure, for this flight arriving 15 or more minutes late. Higher means riskier; use it to rank flights, not as an exact chance for one flight.',
  category: 'Each airline’s flights for the day are ranked by risk. Priority = the riskiest 5% (review first). Monitor = the next 15%. Routine = everyone else. Priority + Monitor together make up the review list.',
  reviewList: 'The review list is each airline’s riskiest 20% of flights for the day: Priority (top 5%) plus Monitor (next 15%). It is a fixed share of every day, so the workload stays manageable.',
  priority: 'Priority = the riskiest 5% of the airline’s flights today. These are the ones to review first.',
  rank: 'Where this flight ranks among all of the airline’s flights today, from #1 (highest risk) down.',
  within: 'Only show flights departing within this many hours of the simulated clock.',
  clock: 'Simulated ops time: the moment you are replaying. The board only shows flights that have not departed yet, and uses nothing from after this time.',
  localTime: 'Departure times are local to each departure airport (CDT, EDT, …). The simulated clock is in Eastern time (ET).',
  busiest: 'The departure airport with the most review-list flights among the upcoming flights in view.',
};
