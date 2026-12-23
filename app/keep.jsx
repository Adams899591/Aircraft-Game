
// Note the only folder that shouldent be deleted on app folder is app/(services)  and auth/[...nextauth]


// Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
// run migration on prisma =>   npx prisma migrate dev --name init
// run this to view postgres database on browser =>     npx prisma studio
// run this Prisma Client code when ever u make a new change on schama.prisma so it can read the migration    =>    npx prisma generate
// to install axios      =>   npm install axios
// npx prisma db seed

// npm install  so it can understand next.js 

// run this to install facker package    =>       npm install @faker-js/faker --sayve-dev
// run this to refresh migration      =>          npx prisma migrate reset 
// run this if u make change on a migration    =>       npx prisma migrate dev --name  GiveItAName


// npm install -D tsx
// npm install @prisma/adapter-pg pg
// npm install -D @types/pg


// install zod for validation      npm install zod


// run this 2 command for bcrypt to hash password
// npm install bcrypt
// npm install -D @types/bcrypt


// run this command to install next auth secret key for .env file ====>  npx auth secret


// install this so u can hamdle sending of email message    =====> npm install nodemailer

// install this to handle pdf dowanload   ===========>  npm install @react-pdf/renderer 

// install this to handle excel dowanload  ============>  npm install exceljs
// npm install inngest
// run this to install inngest globally on your laptop =======>  npm install -D inngest-cli
// run this to start only the inngest server  ========> npx inngest-cli dev -u http://localhost:3000/api/inngest






// ==========================================
// PRISMA & DATABASE COMMANDS (Run these one by one as needed)
// ==========================================

// 1. npx prisma migrate dev --name init
// Creates your very first database migration based on your schema.prisma file, applies it, and creates the tables.

// 2. npx prisma migrate dev --name GiveItAName
// Run this whenever you make new changes to your schema.prisma. It creates a new migration file and updates the database to match.

// 3. npx prisma generate
// Updates the Prisma Client in your node_modules. Run this after changing the schema so your TypeScript code recognizes the new tables and columns.

// 4. npx prisma migrate reset
// Drops your database, recreates it, runs all migrations from scratch, and automatically triggers your seeder. 

// 5. npx prisma studio
// Starts a local web server and opens a visual database GUI in your browser so you can view, add, or delete records.

// 6. npx prisma db seed
// Manually runs the seed script defined in your package.json to populate your database.


// ==========================================
// PACKAGE INSTALLATIONS & SETUP COMMANDS
// ==========================================

// 7. npm install
// Reads your package.json file and installs all the required dependencies your project currently has.

// 8. npm install axios
// Installs Axios for making HTTP API requests.

// 9. npm install zod
// Installs Zod for validating user input and data shapes.

// 10. npm install bcrypt
// Installs bcrypt for securely hashing passwords.

// 11. npm install -D @types/bcrypt
// Installs TypeScript definitions for bcrypt as a dev dependency.

// 12. npm install @prisma/adapter-pg pg
// Installs the Postgres driver and Prisma adapter.

// 13. npm install -D @types/pg
// Installs TypeScript definitions for 'pg' as a dev dependency.

// 14. npm install @faker-js/faker --save-dev
// Installs Faker.js as a dev dependency for generating fake seed data.

// 15. npm install -D tsx
// Installs tsx as a dev dependency for running TypeScript files directly in the terminal.

// 16. npm install next-auth@beta @auth/prisma-adapter
// Installs NextAuth beta and the Prisma adapter for authentication.

// 17. npx auth secret
// Generates and installs a secure Next Auth secret key for your .env file.

// 18. npm install nodemailer
// Installs Nodemailer to handle sending of email messages.

// 19. npm install @react-pdf/renderer
// Installs React PDF renderer to handle PDF downloads.

// 20. npm install exceljs
// Installs ExcelJS to handle Excel file downloads and generation.

// 21. npm install inngest
// Installs Inngest for background jobs, scheduling, and event-driven workflows.

// 22. npm install -D inngest-cli
// Installs the Inngest CLI dev dependency globally/locally on your laptop.


// ==========================================
// ENVIRONMENT & UTILITY COMMANDS
// ==========================================

// 23. Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
// Bypasses script execution restrictions in PowerShell for the current process.

// 24. npx inngest-cli dev -u http://localhost:3000/api/inngest
// Starts only the local Inngest development server pointing to your Next.js API endpoint.














// model User {
//   id                Int       @id @default(autoincrement())
//   name              String
//   email             String    @unique
//   emailVerifiedAt   DateTime?
//   password          String
//   rememberToken     String?
//   createdAt         DateTime  @default(now())
//   updatedAt         DateTime  @updatedAt

//   passwordResetToken PasswordResetToken?
//   sessions           Session[]
// }

// model PasswordResetToken {
//   email     String    @id
//   token     String
//   createdAt DateTime?

//   user      User      @relation(fields: [email], references: [email], onDelete: Cascade)
// }

// model Session {
//   id           String   @id
//   userId       Int?
//   ipAddress    String?  @db.VarChar(45)
//   userAgent    String?  @db.Text
//   payload      String   @db.LongText
//   lastActivity Int

//   user         User?    @relation(fields: [userId], references: [id], onDelete: SetNull)

//   @@index([userId])
// }






// Test-NetConnection smtp.gmail.com -Port 587
// Test-NetConnection smtp.gmail.com -Port 465