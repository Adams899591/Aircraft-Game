// import { PrismaClient } from "@/app/generated/prisma/client";
// import { PrismaPg } from "@prisma/adapter-pg";
// import "dotenv/config";
// import { faker } from "@faker-js/faker";

// const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
// const prisma = new PrismaClient({ adapter });
// console.log("Starting seeding");

// async function seed() {
//     console.log("Function is called");
//     await prisma.user.createMany({
//         data: Array.from({ length: 20 }).map(() => ({
//             name: faker.person.fullName(),
//             email: faker.internet.email(),
//             age: faker.number.int({ min: 18, max: 60 }),
//             nationalty: faker.location.country(),
//             isMarried: faker.datatype.boolean(),
//         })),

        
        
//         // [
            
//         //     // { name: "Adamsa Adams", email: "Adams5511@gmail.com" },
//         //     // { name: "Faridaa Adams", email: "farida512@gmail.com" },
//         //     // { name: "Saraha Adams", email: "sarah521@gmail.com" }
//         // ],
//         skipDuplicates: true,
//     });
//     console.log("End seeding");
// }

// seed()
//     .catch((e) => {
//         console.error(e);
//         process.exit(1);
//     })
//     .finally(async () => {
//         await prisma.$disconnect();
//     });



import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import "dotenv/config";
import { faker } from "@faker-js/faker";
import bcrypt from "bcrypt"; 

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function seed() {
    console.log("Starting seeding...");

    // Optional: Clear the database before seeding
    // await prisma.user.deleteMany(); 

    const NUMBER_OF_USERS = 20;

    // 1. Hash "password123" ONCE before the loop starts to save time
    const defaultHashedPassword = await bcrypt.hash("password123", 10);

    for (let i = 0; i < NUMBER_OF_USERS; i++) {
        const email = faker.internet.email();

        await prisma.user.create({
            data: {
                name: faker.person.fullName(),
                email: email, 
                password: defaultHashedPassword, // 2. Assign the static hashed password here
                emailVerifiedAt: faker.datatype.boolean() ? faker.date.recent() : null,
                rememberToken: faker.string.alphanumeric(15),
                
                profile: {
                    create: {
                        age: faker.number.int({ min: 18, max: 60 }),
                        nationality: faker.location.country(),
                        isMarried: faker.datatype.boolean(),
                        bio: faker.person.bio(),
                        phoneNumber: faker.phone.number(),
                        avatarUrl: faker.image.avatar(),
                    },
                },

                posts: {
                    create: Array.from({ 
                        length: faker.number.int({ min: 1, max: 3 }) 
                    }).map(() => ({
                        title: faker.lorem.sentence(),
                        content: faker.lorem.paragraphs(2),
                    })),
                }
            },
        });

        // 3. Log the email with the known static password
        console.log(`User ${i + 1} created: Email: ${email} | Password: password123`);
    }

    console.log(`Successfully seeded ${NUMBER_OF_USERS} users!`);
}

seed()
    .catch((e) => {
        console.error("Error during seeding:", e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });