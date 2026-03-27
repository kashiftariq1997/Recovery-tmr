export const admins = {
  BRAHIM: {
    email: 'brahim.benzarti@byborgenterprises.com',
    challenge_tag: 'timeTravelChallenge',
  },
  ISTVAN: {
    email: 'istvan.hanacsek@byborgenterprises.com',
    challenge_tag: 'timeTravelChallenge',
  },
  DONIZ: {
    email: 'doniz.pauillac@themillionroses.com',
    challenge_tag: 'timeTravelChallenge',
  },
  MATYAS: {
    email: 'matyas.maraczi@themillionroses.com',
    challenge_tag: 'timeTravelChallenge',
  }
};

export function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = (hash * 31 + char) & 0xffffffff;
  }
  return Math.abs(hash).toString(16);
}

export function generateUniqueString(date: Date, email: string, challenge: string): string {
  const timestamp = date.getTime().toString(36);
  const combinedString = `${timestamp}|${email}|${challenge}`;
  const hash = simpleHash(combinedString);
  return `${timestamp}|${hash}`;
}

export function createDateObject(dateStr: string, timeStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hours, minutes] = timeStr.split(':').map(Number);

  return new Date(year, month - 1, day, hours, minutes);
}