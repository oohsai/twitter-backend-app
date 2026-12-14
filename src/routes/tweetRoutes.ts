import { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { handle, HttpError } from "../http";
import { optional, page, parseId, text, url } from "../validation";

const author = { select: { id: true, name: true, username: true, image: true } };
const MAX_TWEET = 280;

export default function tweetRoutes(prisma: PrismaClient) {
  const router = Router();

  async function assertOwner(id: number, userId: number) {
    const tweet = await prisma.tweet.findUnique({ where: { id } });
    if (!tweet) throw new HttpError(404, "Tweet not found");
    if (tweet.userId !== userId) throw new HttpError(403, "Forbidden");
  }

  router.post(
    "/",
    handle(async (req, res) => {
      const tweet = await prisma.tweet.create({
        data: {
          content: text(req.body?.content, "content", MAX_TWEET),
          image: optional(req.body?.image, (v) => url(v, "image")),
          userId: req.user!.id,
        },
        include: { user: author },
      });
      res.status(201).json(tweet);
    })
  );

  router.get(
    "/",
    handle(async (req, res) => {
      res.json(
        await prisma.tweet.findMany({
          ...page(req.query),
          include: { user: author },
        })
      );
    })
  );

  router.get(
    "/:id",
    handle(async (req, res) => {
      const tweet = await prisma.tweet.findUnique({
        where: { id: parseId(req.params.id) },
        include: { user: author },
      });
      if (!tweet) throw new HttpError(404, "Tweet not found");
      res.json(tweet);
    })
  );

  router.put(
    "/:id",
    handle(async (req, res) => {
      const id = parseId(req.params.id);
      await assertOwner(id, req.user!.id);
      const { content, image } = req.body ?? {};
      const tweet = await prisma.tweet.update({
        where: { id },
        data: {
          content:
            content === undefined
              ? undefined
              : text(content, "content", MAX_TWEET),
          image: optional(image, (v) => url(v, "image")),
        },
        include: { user: author },
      });
      res.json(tweet);
    })
  );

  router.delete(
    "/:id",
    handle(async (req, res) => {
      const id = parseId(req.params.id);
      await assertOwner(id, req.user!.id);
      await prisma.tweet.delete({ where: { id } });
      res.sendStatus(204);
    })
  );

  return router;
}
