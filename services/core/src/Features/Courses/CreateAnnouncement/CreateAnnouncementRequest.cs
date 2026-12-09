using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateAnnouncement
{
    /// <param name="Title">1–160 characters after trimming.</param>
    /// <param name="Body">1–5000 characters after trimming.</param>
    public sealed record CreateAnnouncementRequest(string? Title, string? Body);
}
