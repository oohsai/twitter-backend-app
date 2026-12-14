import { Prisma, PrismaClient } from "@prisma/client";
import { Router } from "express";
import { handle, HttpError } from "../http";
import { optional, page, parseId, text, url, username } from "../validation";

const publicUser = {
  id: true,
  name: true,
  username: true,
  image: true,
  bio: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export default function userRoutes(prisma: PrismaClient) {
  const router = Router();

  function selfId(param: string, userId: number): number {
    const id = parseId(param);
    if (id !== userId) throw new HttpError(403, "Forbidden");
    return id;
  }

  router.get(
    "/",
    handle(async (req, res) => {
      res.json(
        await prisma.user.findMany({
          ...page(req.query),
          select: publicUser,
        })
      );
    })
  );

  router.get(
    "/:id",
    handle(async (req, res) => {
      const id = parseId(req.params.id);
      const user = await prisma.user.findUnique({
        where: { id },
        select: {
          ...publicUser,
          email: id === req.user!.id,
          tweets: { orderBy: { id: "desc" }, take: 20 },
        },
      });
      if (!user) throw new HttpError(404, "User not found");
      res.json(user);
    })
  );

  router.put(
    "/:id",
    handle(async (req, res) => {
      const id = selfId(req.params.id, req.user!.id);
      const body = req.body ?? {};
      const user = await prisma.user.update({
        where: { id },
        data: {
          name: optional(body.name, (v) => text(v, "name", 50)),
          username: optional(body.username, username),
          bio: optional(body.bio, (v) => text(v, "bio", 160)),
          image: optional(body.image, (v) => url(v, "image")),
        },
        select: { ...publicUser, email: true },
      });
      res.json(user);
    })
  );

  router.delete(
    "/:id",
    handle(async (req, res) => {
      const id = selfId(req.params.id, req.user!.id);
      await prisma.$transaction([
        prisma.tweet.deleteMany({ where: { userId: id } }),
        prisma.token.deleteMany({ where: { userId: id } }),
        prisma.user.delete({ where: { id } }),
      ]);
      res.sendStatus(204);
    })
  );

  return router;
}
