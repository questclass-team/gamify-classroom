using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.IntegrationTests.Features.Courses;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Kokpit
{
    public sealed class NoteEndpointTests : CourseTestBase
    {
        private const string Url = "/api/core/me/notes";

        public NoteEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Create_ShouldKeepTheNoteForItsOwnerOnly()
        {
            await GivenGroupAsync();
            var activity = await CreatePageAsync((await CreateSectionAsync("Tydzień 1")).Id, "Strona");

            var note = await CreateAsync(Student, new
            {
                text = "  Przygotować demo  ",
                groupId = Group.Id,
                activityId = activity.Id,
                date = "2026-12-28",
                time = "08:30",
                color = "azure"
            });

            note.Text.ShouldBe("Przygotować demo");
            note.GroupName.ShouldBe("Algorytmy");
            note.ActivityId.ShouldBe(activity.Id);
            note.Date.ShouldBe("2026-12-28");
            note.Time.ShouldBe("08:30");
            note.Done.ShouldBeFalse();
            (await ListAsync(Student)).ShouldBe([note]);
            (await ListAsync(Teacher)).ShouldBeEmpty();
        }

        [Fact]
        public async Task List_ShouldReturnTheShapeTheFrontendReadsInCreationOrder()
        {
            await GivenGroupAsync();
            await CreateAsync(Student, Simple("Pierwsza"));
            await CreateAsync(Student, Simple("Druga"));

            var body = await (await SendAsAsync(Student, HttpMethod.Get, Url)).Content.ReadFromJsonAsync<JsonElement>();

            body.EnumerateArray().Select(note => note.GetProperty("text").GetString()).ShouldBe(["Pierwsza", "Druga"]);
            // frontend/src/api/kokpit.ts: Note
            body[0].EnumerateObject().Select(property => property.Name).ShouldBe([
                "id", "text", "groupId", "groupName", "activityId", "date", "time", "color", "done", "createdAt",
                "updatedAt"
            ]);
        }

        [Fact]
        public async Task Create_WithAWrongTarget_ShouldReturnBadRequestNamingIt()
        {
            await GivenGroupAsync();
            var section = (await CreateSectionAsync("Tydzień 1")).Id;
            var visible = await CreatePageAsync(section, "Strona");
            var hidden = await CreatePageAsync(section, "Tajna", hidden: true);
            var foreign = await AddGroupAsync(await AddUserAsync("mwisniewski", Role.Teacher), "Cudza");

            await RefusedAsync(Student, foreign.Id, null, null, null, "GroupId");
            await RefusedAsync(Teacher, foreign.Id, null, null, null, "GroupId");
            await RefusedAsync(Student, Group.Id, hidden.Id, null, null, "ActivityId");
            await RefusedAsync(Student, Group.Id, Guid.CreateVersion7(), null, null, "ActivityId");
            await RefusedAsync(Student, null, visible.Id, null, null, "ActivityId");
            await RefusedAsync(Student, null, null, null, "08:30", "Date");
            (await CreateAsync(Teacher, new { text = "Ukryta", groupId = Group.Id, activityId = hidden.Id, color = "peri" }))
                .ActivityId.ShouldBe(hidden.Id);
        }

        [Fact]
        public async Task Update_ShouldChangeOnlyWhatWasSent()
        {
            await GivenGroupAsync();
            var note = await CreateAsync(Student, new
            {
                text = "Demo",
                groupId = Group.Id,
                date = "2026-12-28",
                time = "08:30",
                color = "azure"
            });

            var done = await UpdateAsync(Student, note.Id, new { done = true });
            var cleared = await UpdateAsync(
                Student,
                note.Id,
                new { text = "Po demo", groupId = (Guid?)null, date = (string?)null, time = (string?)null });

            done.ShouldBe(note with { Done = true, UpdatedAt = done.UpdatedAt });
            done.UpdatedAt.ShouldBeGreaterThan(note.UpdatedAt);
            cleared.ShouldBe(done with
            {
                Text = "Po demo",
                GroupId = null,
                GroupName = null,
                Date = null,
                Time = null,
                UpdatedAt = cleared.UpdatedAt
            });
            (await ListAsync(Student)).ShouldBe([cleared]);
        }

        [Fact]
        public async Task Update_ShouldCheckTheNoteAsAWhole()
        {
            await GivenGroupAsync();
            var activity = await CreatePageAsync((await CreateSectionAsync("Tydzień 1")).Id, "Strona");
            var other = await AddGroupAsync(Teacher, "Bazy danych");
            var note = await CreateAsync(Teacher, new
            {
                text = "Demo",
                groupId = Group.Id,
                activityId = activity.Id,
                date = "2026-12-28",
                time = "08:30",
                color = "azure"
            });

            await ShouldNameAsync(await PatchAsync(Teacher, note.Id, new { date = (string?)null }), "Date");
            await ShouldNameAsync(await PatchAsync(Teacher, note.Id, new { groupId = (Guid?)null }), "ActivityId");
            await ShouldNameAsync(await PatchAsync(Teacher, note.Id, new { groupId = other.Id }), "ActivityId");
            (await ListAsync(Teacher)).ShouldBe([note]);
        }

        [Fact]
        public async Task Update_AfterLeavingTheGroup_ShouldStillTickTheNoteOff()
        {
            await GivenGroupAsync();
            var note = await CreateAsync(Student, new { text = "Demo", groupId = Group.Id, color = "azure" });
            (await SendAsAsync(Teacher, HttpMethod.Delete, $"/api/core/groups/{Group.Id}/students/{Student.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            var done = await UpdateAsync(Student, note.Id, new { done = true });

            done.Done.ShouldBeTrue();
            done.GroupId.ShouldBe(Group.Id);
            done.GroupName.ShouldBeNull();
        }

        [Fact]
        public async Task DeletingTheActivity_ShouldKeepTheNoteInItsCourse()
        {
            await GivenGroupAsync();
            var activity = await CreatePageAsync((await CreateSectionAsync("Tydzień 1")).Id, "Strona");
            await CreateAsync(Student, new { text = "Demo", groupId = Group.Id, activityId = activity.Id, color = "azure" });

            (await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/activities/{activity.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            var note = (await ListAsync(Student)).ShouldHaveSingleItem();
            note.ActivityId.ShouldBeNull();
            note.GroupId.ShouldBe(Group.Id);
        }

        [Fact]
        public async Task SomeoneElsesNote_ShouldBeNotFound()
        {
            await GivenGroupAsync();
            var note = await CreateAsync(Student, Simple("Moja"));

            await (await PatchAsync(Teacher, note.Id, new { done = true })).ShouldBeProblemAsync(HttpStatusCode.NotFound);
            await (await SendAsAsync(Teacher, HttpMethod.Delete, $"{Url}/{note.Id}"))
                .ShouldBeProblemAsync(HttpStatusCode.NotFound);
            (await ListAsync(Student)).ShouldBe([note]);
        }

        [Fact]
        public async Task Delete_ShouldRemoveTheNoteOnce()
        {
            await GivenGroupAsync();
            var note = await CreateAsync(Student, Simple("Moja"));

            (await SendAsAsync(Student, HttpMethod.Delete, $"{Url}/{note.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await ListAsync(Student)).ShouldBeEmpty();
            await (await SendAsAsync(Student, HttpMethod.Delete, $"{Url}/{note.Id}"))
                .ShouldBeProblemAsync(HttpStatusCode.NotFound);
        }

        [Fact]
        public async Task Create_AtTheSameTimeNearTheLimit_ShouldStopAtAHundredNotes()
        {
            await GivenGroupAsync();
            using (var scope = CreateScope())
            {
                var dbContext = scope.ServiceProvider.GetRequiredService<CoreDbContext>();
                dbContext.Notes.AddRange(Enumerable.Range(0, Note.MaxPerUser - 1).Select(index => new Note
                {
                    OwnerId = Student.Id,
                    Text = $"Notatka {index}",
                    Color = "mist",
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                }));
                await dbContext.SaveChangesAsync();
            }

            var responses = await Task.WhenAll(Enumerable.Range(0, 5)
                .Select(index => SendAsAsync(Student, HttpMethod.Post, Url, Simple($"Nowa {index}"))));

            responses.Count(response => response.StatusCode == HttpStatusCode.Created).ShouldBe(1);
            responses.Count(response => response.StatusCode == HttpStatusCode.Conflict).ShouldBe(4);
            (await ListAsync(Student)).Count.ShouldBe(Note.MaxPerUser);
        }

        private static object Simple(string text)
        {
            return new { text, color = "lavender" };
        }

        private async Task<NoteResponse> CreateAsync(User caller, object body)
        {
            var response = await SendAsAsync(caller, HttpMethod.Post, Url, body);
            response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());

            return (await response.Content.ReadFromJsonAsync<NoteResponse>())!;
        }

        private Task<HttpResponseMessage> PatchAsync(User caller, Guid noteId, object body)
        {
            return SendAsAsync(caller, HttpMethod.Patch, $"{Url}/{noteId}", body);
        }

        private async Task<NoteResponse> UpdateAsync(User caller, Guid noteId, object body)
        {
            var response = await PatchAsync(caller, noteId, body);
            response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());

            return (await response.Content.ReadFromJsonAsync<NoteResponse>())!;
        }

        private async Task<List<NoteResponse>> ListAsync(User caller)
        {
            var response = await SendAsAsync(caller, HttpMethod.Get, Url);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<List<NoteResponse>>())!;
        }

        private async Task RefusedAsync(User caller, Guid? groupId, Guid? activityId, string? date, string? time, string field)
        {
            await ShouldNameAsync(
                await SendAsAsync(caller, HttpMethod.Post, Url, new { text = "Notatka", groupId, activityId, date, time, color = "peri" }),
                field);
        }

        private static async Task ShouldNameAsync(HttpResponseMessage response, string field)
        {
            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).ShouldBe([field]);
        }
    }
}
