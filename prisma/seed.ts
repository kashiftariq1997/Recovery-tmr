import { PrismaClient, LuckyDrawStatus, AdminOperationStatus } from '@prisma/client';
import { DateTime } from 'luxon';
import inquirer from 'inquirer';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Interactive Database Seeding Tool');
  console.log('=====================================\n');

  // Interactive prompts
  const answers = await inquirer.prompt([
    {
      type: 'list',
      name: 'seedType',
      message: 'What would you like to seed?',
      choices: [
        { name: '🎲 Lucky Draw Entries', value: 'luckyDraw' },
        { name: '🔧 Admin Operations', value: 'adminOperations' },
        { name: '📁 File Exports', value: 'fileExports' },
        { name: '🎯 All Data Types', value: 'all' }
      ]
    }
  ]);

  if (answers.seedType === 'luckyDraw' || answers.seedType === 'all') {
    await seedLuckyDraw();
  }

  if (answers.seedType === 'adminOperations' || answers.seedType === 'all') {
    await seedAdminOperations();
  }

  if (answers.seedType === 'fileExports' || answers.seedType === 'all') {
    await seedFileExports();
  }

  console.log('\n✅ Seeding completed successfully!');
}

async function seedLuckyDraw() {
  console.log('\n🎲 Setting up Lucky Draw seeding...\n');

  const luckyDrawAnswers = await inquirer.prompt([
    {
      type: 'input',
      name: 'shop',
      message: 'Enter the shop domain (e.g., test-shop.myshopify.com):',
      default: 'test-shop.myshopify.com',
      validate: (input) => {
        if (!input.trim()) return 'Shop domain is required';
        if (!input.includes('.myshopify.com')) return 'Please enter a valid Shopify domain';
        return true;
      }
    },
    {
      type: 'input',
      name: 'year',
      message: 'Enter the year for applications:',
      default: new Date().getFullYear().toString(),
      validate: (input) => {
        const year = parseInt(input);
        if (isNaN(year) || year < 2020 || year > 2030) return 'Please enter a valid year (2020-2030)';
        return true;
      }
    },
    {
      type: 'input',
      name: 'month',
      message: 'Enter the month (1-12):',
      default: (new Date().getMonth() + 1).toString(),
      validate: (input) => {
        const month = parseInt(input);
        if (isNaN(month) || month < 1 || month > 12) return 'Please enter a valid month (1-12)';
        return true;
      }
    },
    {
      type: 'input',
      name: 'day',
      message: 'Enter the day (1-31):',
      default: new Date().getDate().toString(),
      validate: (input) => {
        const day = parseInt(input);
        if (isNaN(day) || day < 1 || day > 31) return 'Please enter a valid day (1-31)';
        return true;
      }
    },
    {
      type: 'confirm',
      name: 'hasWinner',
      message: 'Should there be a winner for this day?',
      default: true
    },
    {
      type: 'input',
      name: 'entryCount',
      message: 'How many entries should be created?',
      default: '10',
      validate: (input) => {
        const count = parseInt(input);
        if (isNaN(count) || count < 1 || count > 100) return 'Please enter a number between 1 and 100';
        return true;
      }
    }
  ]);

  const { shop, year, month, day, hasWinner, entryCount } = luckyDrawAnswers;
  const targetDate = DateTime.fromObject({
    year: parseInt(year),
    month: parseInt(month),
    day: parseInt(day),
    hour: 12,
    minute: 0,
    second: 0
  }, { zone: 'UTC' });

  console.log(`\n📝 Creating ${entryCount} lucky draw entries for ${targetDate.toISODate()}...`);

  // Fixed product and variant IDs (not randomized as requested)
  const productVariants = [
    {
      productId: '9585864802646',
      variantId: '50302063182166'
    },
    {
      productId: '9585864933718',
      variantId: '50302063313238'
    },
    {
      productId: '9585863459158',
      variantId: '50302061379926'
    }
  ];

  // Sample addresses for variety
  const sampleAddresses = [
    {
      name: 'John Smith',
      email: 'john.smith@example.com',
      phone: '+1234567890',
      address: '123 Main Street',
      address2: 'Apt 4B',
      city: 'New York',
      province: 'NY',
      zip: '10001',
      country: 'United States'
    },
    {
      name: 'Sarah Johnson',
      email: 'sarah.johnson@example.com',
      phone: '+1987654321',
      address: '456 Oak Avenue',
      city: 'Los Angeles',
      province: 'CA',
      zip: '90210',
      country: 'United States'
    },
    {
      name: 'Michael Brown',
      email: 'michael.brown@example.com',
      phone: '+1555123456',
      address: '789 Pine Road',
      address2: 'Unit 12',
      city: 'Chicago',
      province: 'IL',
      zip: '60601',
      country: 'United States'
    },
    {
      name: 'Emily Davis',
      email: 'emily.davis@example.com',
      phone: '+1444987654',
      address: '321 Elm Street',
      city: 'Miami',
      province: 'FL',
      zip: '33101',
      country: 'United States'
    },
    {
      name: 'David Wilson',
      email: 'david.wilson@example.com',
      phone: '+1333456789',
      address: '654 Maple Drive',
      city: 'Seattle',
      province: 'WA',
      zip: '98101',
      country: 'United States'
    }
  ];

  // Occasions for variety
  const occasions = [
    'Birthday',
    'Anniversary',
    'Valentine\'s Day',
    'Mother\'s Day',
    'Christmas',
    'Just Because',
    'Congratulations',
    'Get Well Soon'
  ];

  // Gift messages for variety
  const giftMessages = [
    'Happy Birthday! Hope your day is as beautiful as these roses.',
    'Thinking of you today and always.',
    'Congratulations on your special achievement!',
    'Wishing you a speedy recovery.',
    'You mean the world to me.',
    'Just wanted to brighten your day!',
    'Thank you for everything you do.',
    'Celebrating you today!'
  ];

  const luckyDrawEntries = [];
  const totalEntries = parseInt(entryCount);
  
  // Determine winner index if there should be a winner
  const winnerIndex = hasWinner ? Math.floor(Math.random() * totalEntries) : -1;

  for (let i = 0; i < totalEntries; i++) {
    const address = sampleAddresses[i % sampleAddresses.length];
    const productVariant = productVariants[i % productVariants.length];
    const occasion = occasions[Math.floor(Math.random() * occasions.length)];
    const giftMessage = giftMessages[Math.floor(Math.random() * giftMessages.length)];
    
    // Create email addresses with some duplicates
    // About 30% chance of reusing an existing email, 70% chance of creating a new unique one
    let emailToUse: string;
    if (i > 0 && Math.random() < 0.3) {
      // Reuse an email from a previous entry (pick randomly from first few entries)
      const maxPreviousIndex = Math.min(i - 1, 4); // Only look at up to 5 previous entries
      const randomPreviousIndex = Math.floor(Math.random() * (maxPreviousIndex + 1));
      emailToUse = luckyDrawEntries[randomPreviousIndex].email;
    } else {
      // Create a unique email
      emailToUse = address.email.replace('@', `+entry${i}@`);
    }
    
    // Random delivery date (1-14 days from entry date)
    const deliveryDate = targetDate.plus({ days: Math.floor(Math.random() * 14) + 1 });
    
    // Add some random hours/minutes to the target date for variety
    const entryTime = targetDate.plus({ 
      hours: Math.floor(Math.random() * 12), 
      minutes: Math.floor(Math.random() * 60) 
    });
    
    const formBody = {
      name: address.name,
      email: emailToUse,
      phone: address.phone,
      address: address.address,
      address2: address.address2,
      city: address.city,
      province: address.province,
      zip: address.zip,
      country: address.country,
      delivery_date: deliveryDate.toISODate(),
      gift_message: giftMessage,
      occasion: occasion
    };

    // Determine status based on winner logic
    let status: LuckyDrawStatus = LuckyDrawStatus.PENDING;
    let isWinner = false;
    let wonAt = null;
    let lostAt = null;

    if (hasWinner) {
      if (i === winnerIndex) {
        status = LuckyDrawStatus.WON;
        isWinner = true;
        wonAt = entryTime.plus({ hours: 2 }).toJSDate(); // Winner announced 2 hours later
      } else {
        status = LuckyDrawStatus.LOST;
        lostAt = entryTime.plus({ hours: 2 }).toJSDate();
      }
    }
    // If no winner, all remain PENDING (status = LuckyDrawStatus.PENDING is already set)

    luckyDrawEntries.push({
      shop,
      email: emailToUse,
      formBody: JSON.stringify(formBody),
      isWinner,
      productId: productVariant.productId,
      variantId: productVariant.variantId,
      customerId: null, // Never add customer ID as requested
      discountId: isWinner ? `gid://shopify/DiscountCode/${Math.floor(Math.random() * 1000000)}` : null,
      status,
      wonAt,
      lostAt,
      createdAt: entryTime.toJSDate(),
      updatedAt: entryTime.toJSDate()
    });
  }

  // Insert all lucky draw entries
  for (const entry of luckyDrawEntries) {
    await prisma.luckyDraw.create({
      data: entry
    });
  }

  const winners = luckyDrawEntries.filter(e => e.isWinner).length;
  const lost = luckyDrawEntries.filter(e => e.status === LuckyDrawStatus.LOST).length;
  const pending = luckyDrawEntries.filter(e => e.status === LuckyDrawStatus.PENDING).length;

  console.log(`✅ Created ${luckyDrawEntries.length} lucky draw entries`);
  console.log(`🏆 Winners: ${winners}`);
  console.log(`❌ Lost entries: ${lost}`);
  console.log(`⏳ Pending entries: ${pending}`);
}

async function seedAdminOperations() {
  console.log('\n🔧 Creating admin operations...');
  
  const operationsAnswers = await inquirer.prompt([
    {
      type: 'input',
      name: 'shop',
      message: 'Enter the shop domain for admin operations:',
      default: 'test-shop.myshopify.com'
    }
  ]);

  const { shop } = operationsAnswers;
  const now = DateTime.now();
  
  const adminOperations = [
    {
      shop,
      type: 'EXPORT',
      name: 'Lucky Draw Export - Daily Winners',
      status: AdminOperationStatus.COMPLETED,
      progress: 100,
      total: 50,
      processed: 50,
      data: JSON.stringify({ 
        dateRange: { 
          start: now.minus({ days: 7 }).toISODate(), 
          end: now.toISODate() 
        },
        filters: { status: 'WON' }
      }),
      result: JSON.stringify({ 
        exportedRecords: 5,
        filename: 'lucky-draw-winners-export.xlsx'
      })
    },
    {
      shop,
      type: 'BULK_UPDATE',
      name: 'Process Lucky Draw Results',
      status: AdminOperationStatus.RUNNING,
      progress: 75,
      total: 100,
      processed: 75,
      data: JSON.stringify({ 
        operation: 'determine_winners',
        batchSize: 100
      })
    },
    {
      shop,
      type: 'NOTIFICATION',
      name: 'Send Winner Notifications',
      status: AdminOperationStatus.PENDING,
      progress: 0,
      total: 10,
      processed: 0,
      data: JSON.stringify({ 
        notificationType: 'email',
        template: 'winner_announcement'
      })
    }
  ];

  for (const operation of adminOperations) {
    await prisma.adminOperation.create({
      data: operation
    });
  }

  console.log(`✅ Created ${adminOperations.length} admin operations`);
}

async function seedFileExports() {
  console.log('\n📁 Creating file exports...');
  
  const exportsAnswers = await inquirer.prompt([
    {
      type: 'input',
      name: 'shop',
      message: 'Enter the shop domain for file exports:',
      default: 'test-shop.myshopify.com'
    }
  ]);

  const { shop } = exportsAnswers;
  
  const fileExports = [
    {
      shop,
      filename: 'lucky-draw-entries-2024-12.xlsx',
      url: '/exports/lucky-draw-entries-2024-12.xlsx',
      automatic: true,
      type: 'lucky_draw_entries'
    },
    {
      shop,
      filename: 'lucky-draw-winners-2024-12.xlsx',
      url: '/exports/lucky-draw-winners-2024-12.xlsx',
      automatic: false,
      type: 'lucky_draw_winners'
    },
    {
      shop,
      filename: 'lucky-draw-analytics-report.xlsx',
      url: '/exports/lucky-draw-analytics-report.xlsx',
      automatic: true,
      type: 'analytics'
    }
  ];

  for (const fileExport of fileExports) {
    await prisma.fileExport.create({
      data: fileExport
    });
  }

  console.log(`✅ Created ${fileExports.length} file exports`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('❌ Error seeding database:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
