using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.SystemMessages.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.SystemMessages
{
    public sealed class SystemMessageEndpointTests : IntegrationTestBase
    {
        private const string Url = "/api/core/system-message";
        private const string AdminUrl = "/api/core/admin/system-message";

        public SystemMessageEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Get_WhenThereIsNoMessage_ShouldReturnNoContent()
        {
            var student = await AddUserAsync("student");

            var response = await SendAsAsync(student, HttpMethod.Get, Url);

            response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }

        [Fact]
        public async Task Publish_ShouldShowTheMessageToEverySignedInUser()
        {
            var admin = await AddUserAsync("admin", Role.Admin, "Anna", "Administratorka");
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var student = await AddUserAsync("student");
            var expiresAt = DateTimeOffset.UtcNow.AddDays(2);

            var response = await PublishAsync(admin, new { text = "  Przerwa techniczna w sobotę.  ", level = "warning", expiresAt });

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var published = (await response.Content.ReadFromJsonAsync<SystemMessageResponse>())!;
            published.Text.ShouldBe("Przerwa techniczna w sobotę.");
            published.Level.ShouldBe("warning");
            published.ExpiresAt.ShouldBe(expiresAt.ToDatabasePrecision());
            published.UpdatedBy.ShouldBe("Anna Administratorka");

            foreach (var reader in new[] { admin, teacher, student })
            {
                var shown = await SendAsAsync(reader, HttpMethod.Get, Url);

                shown.StatusCode.ShouldBe(HttpStatusCode.OK);
                (await shown.Content.ReadFromJsonAsync<SystemMessageResponse>()).ShouldBe(published);
            }
        }

        [Fact]
        public async Task Publish_ShouldReturnTheShapeTheFrontendReads()
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await PublishAsync(admin, new { text = "Tekst", level = "info", expiresAt = DateTimeOffset.UtcNow.AddHours(1) });

            // frontend/src/api/systemMessage.ts: SystemMessage
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            body.EnumerateObject().Select(property => property.Name)
                .ShouldBe(["text", "level", "expiresAt", "updatedAt", "updatedBy"]);
        }

        [Fact]
        public async Task Publish_AgainAndAtTheSameTime_ShouldKeepOneMessageAndLogEveryChange()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var otherAdmin = await AddUserAsync("admin2", Role.Admin);
            var expiresAt = DateTimeOffset.UtcNow.AddDays(1);

            var responses = await Task.WhenAll(Enumerable.Range(0, 5).Select(index => PublishAsync(
                index % 2 == 0 ? admin : otherAdmin,
                new { text = $"Komunikat {index}", level = "info", expiresAt })));
            (await PublishAsync(admin, new { text = "Ostatni", level = "info", expiresAt })).EnsureSuccessStatusCode();

            responses.ShouldAllBe(response => response.StatusCode == HttpStatusCode.OK);
            (await ReadAsync(admin))!.Text.ShouldBe("Ostatni");
            using var scope = CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<CoreDbContext>();
            (await dbContext.SystemMessages.CountAsync()).ShouldBe(1);
            (await dbContext.AuditEvents.CountAsync(auditEvent => auditEvent.Type == AuditEventTypes.SystemMessageChanged))
                .ShouldBe(6);
        }

        [Fact]
        public async Task Get_WhenTheMessageHasExpired_ShouldReturnNoContent()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var student = await AddUserAsync("student");
            using (var scope = CreateScope())
            {
                var dbContext = scope.ServiceProvider.GetRequiredService<CoreDbContext>();
                dbContext.SystemMessages.Add(new SystemMessage
                {
                    Text = "Wczorajszy komunikat",
                    Level = SystemMessageLevels.Info,
                    ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(-1),
                    UpdatedAt = DateTimeOffset.UtcNow.AddDays(-1),
                    UpdatedById = admin.Id
                });
                await dbContext.SaveChangesAsync();
            }

            var response = await SendAsAsync(student, HttpMethod.Get, Url);

            response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }

        [Fact]
        public async Task Remove_ShouldTakeTheMessageDownAndLogItOnce()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var student = await AddUserAsync("student");
            (await PublishAsync(admin, new { text = "Tekst", level = "info", expiresAt = DateTimeOffset.UtcNow.AddDays(1) }))
                .EnsureSuccessStatusCode();

            (await SendAsAsync(admin, HttpMethod.Delete, AdminUrl)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await SendAsAsync(admin, HttpMethod.Delete, AdminUrl)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await SendAsAsync(student, HttpMethod.Get, Url)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            using var scope = CreateScope();
            var actions = await scope.ServiceProvider.GetRequiredService<CoreDbContext>().AuditEvents
                .OrderBy(auditEvent => auditEvent.At)
                .Select(auditEvent => auditEvent.Details)
                .ToListAsync();
            actions.Select(details => JsonDocument.Parse(details).RootElement.GetProperty("action").GetString())
                .ShouldBe(["published", "removed"]);
        }

        [Theory]
        [InlineData("", "info", 1, "Text")]
        [InlineData("   ", "info", 1, "Text")]
        [InlineData("Tekst", "error", 1, "Level")]
        [InlineData("Tekst", "info", -1, "ExpiresAt")]
        [InlineData("Tekst", "info", 31 * 24, "ExpiresAt")]
        public async Task Publish_WithAWrongField_ShouldReturnBadRequestNamingIt(
            string text,
            string level,
            int hoursFromNow,
            string field)
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await PublishAsync(admin, new { text, level, expiresAt = DateTimeOffset.UtcNow.AddHours(hoursFromNow) });

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).ShouldBe([field]);
            (await SendAsAsync(admin, HttpMethod.Get, Url)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }

        [Fact]
        public async Task Publish_WithTextLongerThan300Characters_ShouldReturnBadRequest()
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await PublishAsync(admin, new
            {
                text = new string('a', 301),
                level = "info",
                expiresAt = DateTimeOffset.UtcNow.AddHours(1)
            });

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").GetProperty("Text")[0].GetString().ShouldBe("Text must be 1 to 300 characters.");
        }

        [Theory]
        [InlineData(Role.Teacher)]
        [InlineData(Role.Student)]
        public async Task PublishAndRemove_ForAnyoneButAnAdmin_ShouldBeForbidden(Role role)
        {
            var caller = await AddUserAsync("ktos", role);

            var publish = await PublishAsync(caller, new { text = "Tekst", level = "info", expiresAt = DateTimeOffset.UtcNow.AddHours(1) });
            var remove = await SendAsAsync(caller, HttpMethod.Delete, AdminUrl);

            await publish.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
            await remove.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        }

        [Theory]
        [InlineData("GET", Url)]
        [InlineData("PUT", AdminUrl)]
        [InlineData("DELETE", AdminUrl)]
        public async Task Endpoints_WithoutAToken_ShouldBeUnauthorized(string method, string url)
        {
            var request = new HttpRequestMessage(new HttpMethod(method), url);

            if (method == "PUT")
            {
                request.Content = JsonContent.Create(new { text = "Tekst", level = "info", expiresAt = DateTimeOffset.UtcNow.AddHours(1) });
            }

            var response = await Client.SendAsync(request);

            await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        private Task<HttpResponseMessage> PublishAsync(User caller, object body)
        {
            return SendAsAsync(caller, HttpMethod.Put, AdminUrl, body);
        }

        private async Task<SystemMessageResponse?> ReadAsync(User caller)
        {
            return await (await SendAsAsync(caller, HttpMethod.Get, Url)).Content.ReadFromJsonAsync<SystemMessageResponse>();
        }
    }
}
