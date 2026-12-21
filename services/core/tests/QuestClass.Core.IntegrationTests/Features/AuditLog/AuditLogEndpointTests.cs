using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Time;
using QuestClass.Core.Entities;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.AuditLog
{
    public sealed class AuditLogEndpointTests : IntegrationTestBase
    {
        private const string ListUrl = "/api/core/admin/events";
        private const string ExportUrl = "/api/core/admin/events/export.csv";

        private static readonly DateTimeOffset _start = new(2026, 12, 1, 8, 0, 0, TimeSpan.Zero);

        public AuditLogEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task List_ShouldShowWhatTheRealActionsDidNewestFirst()
        {
            var admin = await AddUserAsync("admin", Role.Admin, "Anna", "Administratorka");
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher, "Jan", "Kowalski");
            var student = await AddUserAsync("kwojcik", firstName: "Katarzyna", lastName: "Wójcik");
            var group = await AddGroupAsync(teacher, "Algorytmy");

            (await LoginAsync("Student", "zle-haslo")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
            (await SendAsAsync(admin, HttpMethod.Put, "/api/core/admin/users/kwojcik/role", new { role = "teacher" }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            (await SendAsAsync(teacher, HttpMethod.Post, $"/api/core/groups/{group.Id}/archive"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            (await ImportAsync(admin, "konta-zima.csv", "anowak,Anna,Nowak,student\nkwojcik,K,W,student\n"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);

            var page = await ListAsync(admin);

            page.GetProperty("total").GetInt32().ShouldBe(4);
            var items = page.GetProperty("items").EnumerateArray().ToList();
            items.Select(item => item.GetProperty("type").GetString())
                .ShouldBe(["accounts_imported", "group_archived", "role_changed", "login_failed"]);

            var import = items[0];
            import.GetProperty("actorLogin").GetString().ShouldBe("admin");
            import.GetProperty("actorName").GetString().ShouldBe("Anna Administratorka");
            import.GetProperty("targetType").GetString().ShouldBe("import");
            import.GetProperty("targetLabel").GetString().ShouldBe("konta-zima.csv");
            ShouldBeJson(import.GetProperty("details"), """{"fileName":"konta-zima.csv","added":1,"skipped":1}""");

            var archive = items[1];
            archive.GetProperty("actorLogin").GetString().ShouldBe("nauczyciel");
            archive.GetProperty("targetType").GetString().ShouldBe("group");
            archive.GetProperty("targetId").GetString().ShouldBe(group.Id.ToString());
            archive.GetProperty("targetLabel").GetString().ShouldBe("Algorytmy");

            var roleChange = items[2];
            roleChange.GetProperty("targetId").GetString().ShouldBe(student.Id.ToString());
            roleChange.GetProperty("targetLabel").GetString().ShouldBe("Katarzyna Wójcik (kwojcik)");
            ShouldBeJson(roleChange.GetProperty("details"), """{"from":"student","to":"teacher"}""");

            var failedLogin = items[3];
            failedLogin.GetProperty("actorLogin").ValueKind.ShouldBe(JsonValueKind.Null);
            failedLogin.GetProperty("actorName").ValueKind.ShouldBe(JsonValueKind.Null);
            failedLogin.GetProperty("targetType").ValueKind.ShouldBe(JsonValueKind.Null);
            ShouldBeJson(failedLogin.GetProperty("details"), """{"login":"student","reason":"invalid_credentials"}""");
        }

        [Fact]
        public async Task List_ShouldReturnThePageShapeTheFrontendReads()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            await AddEventAsync(AuditEvents.LoginFailed("nikt", AuditEvents.LoginFailureReasons.InvalidCredentials, _start));

            var page = await ListAsync(admin);

            // frontend/src/api/accounts.ts: AdminPage<AdminEvent>
            page.EnumerateObject().Select(property => property.Name).ShouldBe(["items", "total", "page", "pageSize"]);
            page.GetProperty("page").GetInt32().ShouldBe(1);
            page.GetProperty("pageSize").GetInt32().ShouldBe(50);
            page.GetProperty("items")[0].EnumerateObject().Select(property => property.Name).ShouldBe(
                ["id", "at", "type", "actorLogin", "actorName", "targetType", "targetId", "targetLabel", "details"]);
            page.GetProperty("items")[0].GetProperty("at").GetString().ShouldBe("2026-12-01T08:00:00+00:00");
        }

        [Fact]
        public async Task List_WhenSomethingWasRefusedOrChangedNothing_ShouldNotLogIt()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            await AddGroupAsync(teacher, "Aktywna");
            var archived = await AddGroupAsync(teacher, "Archiwum", DateTimeOffset.UtcNow);

            // A teacher with an active group keeps the role (409), and a role set again changes nothing.
            (await SendAsAsync(admin, HttpMethod.Put, "/api/core/admin/users/nauczyciel/role", new { role = "student" }))
                .StatusCode.ShouldBe(HttpStatusCode.Conflict);
            (await SendAsAsync(admin, HttpMethod.Put, "/api/core/admin/users/nauczyciel/role", new { role = "teacher" }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            (await SendAsAsync(teacher, HttpMethod.Post, $"/api/core/groups/{archived.Id}/archive"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            (await ImportAsync(admin, "zly.csv", "bez naglowka\n", header: false))
                .StatusCode.ShouldBe(HttpStatusCode.BadRequest);
            (await LoginAsync("nauczyciel", FakeLdapAuthenticator.Password)).StatusCode.ShouldBe(HttpStatusCode.OK);

            (await StoredEventsAsync()).ShouldBeEmpty();
        }

        [Fact]
        public async Task List_WhenTheAccountIsNotImported_ShouldLogTheReason()
        {
            await AddUserAsync("admin", Role.Admin);

            (await LoginAsync("nowy", FakeLdapAuthenticator.Password)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

            var logged = (await StoredEventsAsync()).ShouldHaveSingleItem();
            logged.Type.ShouldBe(AuditEventTypes.LoginFailed);
            // jsonb keeps its own spacing and key order, so the stored text is compared as JSON.
            ShouldBeJson(JsonDocument.Parse(logged.Details).RootElement, """{"login":"nowy","reason":"account_not_imported"}""");
        }

        [Fact]
        public async Task List_ShouldFilterByTypesActorAndTimeRange()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);
            var failedLogin = await AddEventAsync(
                AuditEvents.LoginFailed("nikt", AuditEvents.LoginFailureReasons.InvalidCredentials, _start));
            var roleChange = await AddEventAsync(
                AuditEvents.RoleChanged(admin.Id, teacher, Role.Student, Role.Teacher, _start.AddHours(1)));
            var archive = await AddEventAsync(AuditEvents.GroupArchived(teacher.Id, group, _start.AddHours(2)));
            var import = await AddEventAsync(AuditEvents.AccountsImported(admin.Id, "a.csv", 1, 0, _start.AddHours(3)));

            (await ListIdsAsync(admin, "type=role_changed,accounts_imported")).ShouldBe([import.Id, roleChange.Id]);
            (await ListIdsAsync(admin, "actor=ADMIN")).ShouldBe([import.Id, roleChange.Id]);
            (await ListIdsAsync(admin, "actor=nikt")).ShouldBeEmpty();
            (await ListIdsAsync(admin, "from=2026-12-01T09:00:00Z&to=2026-12-01T11:00:00Z"))
                .ShouldBe([archive.Id, roleChange.Id]);
            (await ListIdsAsync(admin, "from=2026-12-01T09:00:00%2B01:00")).ShouldBe(
                [import.Id, archive.Id, roleChange.Id, failedLogin.Id]);
        }

        [Fact]
        public async Task List_ShouldPageNewestFirstAndCountEveryMatch()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var events = new List<AuditEvent>();

            for (var hour = 0; hour < 5; hour++)
            {
                events.Add(await AddEventAsync(AuditEvents.LoginFailed(
                    $"proba{hour}",
                    AuditEvents.LoginFailureReasons.InvalidCredentials,
                    _start.AddHours(hour))));
            }

            var secondPage = await ListAsync(admin, "page=2&pageSize=2");
            var pastTheEnd = await ListAsync(admin, "page=4&pageSize=2");

            secondPage.GetProperty("total").GetInt32().ShouldBe(5);
            secondPage.GetProperty("page").GetInt32().ShouldBe(2);
            secondPage.GetProperty("pageSize").GetInt32().ShouldBe(2);
            Ids(secondPage).ShouldBe([events[2].Id, events[1].Id]);
            Ids(pastTheEnd).ShouldBeEmpty();
            pastTheEnd.GetProperty("total").GetInt32().ShouldBe(5);
        }

        [Fact]
        public async Task List_WhenTheActorsAccountWasDeleted_ShouldStillNameThem()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var formerAdmin = await AddUserAsync("bylyadmin", Role.Admin, "Były", "Administrator");
            var student = await AddUserAsync("kwojcik");
            await AddEventAsync(AuditEvents.RoleChanged(formerAdmin.Id, student, Role.Student, Role.Teacher, _start));
            await SoftDeleteAsync(formerAdmin);

            var item = (await ListAsync(admin, "actor=bylyadmin")).GetProperty("items")[0];

            item.GetProperty("actorLogin").GetString().ShouldBe("bylyadmin");
            item.GetProperty("actorName").GetString().ShouldBe("Były Administrator");
        }

        [Theory]
        [InlineData("type=logowanie", "Type")]
        [InlineData("actor=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "Actor")]
        [InlineData("from=wczoraj", "From")]
        [InlineData("to=2026-12-01T00:00:00Z&from=2026-12-02T00:00:00Z", "To")]
        [InlineData("page=0", "Page")]
        [InlineData("pageSize=201", "PageSize")]
        public async Task List_WithAWrongFilter_ShouldReturnBadRequestNamingIt(string query, string field)
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await SendAsAsync(admin, HttpMethod.Get, $"{ListUrl}?{query}");

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).ShouldBe([field]);
        }

        [Fact]
        public async Task Export_ShouldDownloadTheFilteredLogAsAPolishCsv()
        {
            var admin = await AddUserAsync("admin", Role.Admin, "Anna", "Administratorka");
            var student = await AddUserAsync("kwojcik", firstName: "Katarzyna", lastName: "Wójcik");
            await AddEventAsync(AuditEvents.RoleChanged(admin.Id, student, Role.Student, Role.Teacher, _start));
            await AddEventAsync(AuditEvents.LoginFailed("nikt", AuditEvents.LoginFailureReasons.InvalidCredentials, _start));

            var response = await SendAsAsync(admin, HttpMethod.Get, $"{ExportUrl}?type=role_changed");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            response.Content.Headers.ContentType!.ToString().ShouldBe("text/csv; charset=utf-8");
            response.Content.Headers.ContentDisposition!.DispositionType.ShouldBe("attachment");
            response.Content.Headers.ContentDisposition.FileName.ShouldBe(
                $"zdarzenia-{PolishTime.Today(TimeProvider.System)}.csv");
            var bytes = await response.Content.ReadAsByteArrayAsync();
            bytes[..3].ShouldBe(new byte[] { 0xEF, 0xBB, 0xBF });
            Encoding.UTF8.GetString(bytes[3..]).ShouldBe(
                "Data;Rodzaj;Kto;Czego dotyczy;Szczegóły\r\n" +
                "2026-12-01 09:00:00;Zmiana roli;Anna Administratorka (admin);Katarzyna Wójcik (kwojcik);" +
                "Rola: student → nauczyciel\r\n");
        }

        [Fact]
        public async Task Export_ShouldDefuseAGroupNameATeacherMadeLookLikeAFormula()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher, "=HYPERLINK(\"http://zly.example\")");
            (await SendAsAsync(teacher, HttpMethod.Post, $"/api/core/groups/{group.Id}/archive"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);

            var text = await (await SendAsAsync(admin, HttpMethod.Get, ExportUrl)).Content.ReadAsStringAsync();

            text.ShouldContain(";\"'=HYPERLINK(\"\"http://zly.example\"\")\";");
        }

        [Fact]
        public async Task Export_WithAWrongFilter_ShouldReturnBadRequestNamingIt()
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await SendAsAsync(admin, HttpMethod.Get, $"{ExportUrl}?to=jutro");

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).ShouldBe(["To"]);
        }

        [Theory]
        [InlineData(ListUrl, Role.Teacher)]
        [InlineData(ListUrl, Role.Student)]
        [InlineData(ExportUrl, Role.Teacher)]
        [InlineData(ExportUrl, Role.Student)]
        public async Task Endpoints_ForAnyoneButAnAdmin_ShouldBeForbidden(string url, Role role)
        {
            var caller = await AddUserAsync("ktos", role);

            var response = await SendAsAsync(caller, HttpMethod.Get, url);

            await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        }

        [Theory]
        [InlineData(ListUrl)]
        [InlineData(ExportUrl)]
        public async Task Endpoints_WithoutAToken_ShouldBeUnauthorized(string url)
        {
            var response = await Client.GetAsync(url);

            await response.ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        private Task<HttpResponseMessage> LoginAsync(string login, string password)
        {
            return Client.PostAsJsonAsync("/api/core/auth/login", new { login, password });
        }

        private Task<HttpResponseMessage> ImportAsync(User admin, string fileName, string rows, bool header = true)
        {
            var file = new ByteArrayContent(Encoding.UTF8.GetBytes((header ? "login,first_name,last_name,role\n" : "") + rows));
            file.Headers.ContentType = new MediaTypeHeaderValue("text/csv");

            return SendAsAsync(
                admin,
                HttpMethod.Post,
                "/api/core/admin/users/import",
                new MultipartFormDataContent { { file, "file", fileName } });
        }

        private async Task<JsonElement> ListAsync(User admin, string query = "")
        {
            var response = await SendAsAsync(admin, HttpMethod.Get, $"{ListUrl}?{query}");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            return await response.Content.ReadFromJsonAsync<JsonElement>();
        }

        private async Task<IReadOnlyList<Guid>> ListIdsAsync(User admin, string query)
        {
            return Ids(await ListAsync(admin, query));
        }

        private static IReadOnlyList<Guid> Ids(JsonElement page)
        {
            return page.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("id").GetGuid()).ToList();
        }

        /// <summary>The same JSON, whatever the order of the properties (jsonb sorts them its own way).</summary>
        private static void ShouldBeJson(JsonElement actual, string expected)
        {
            JsonElement.DeepEquals(actual, JsonDocument.Parse(expected).RootElement)
                .ShouldBeTrue($"{actual.GetRawText()} should be {expected}");
        }

        private async Task<AuditEvent> AddEventAsync(AuditEvent auditEvent)
        {
            using var scope = CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<CoreDbContext>();

            dbContext.AuditEvents.Add(auditEvent);
            await dbContext.SaveChangesAsync();

            return auditEvent;
        }

        private async Task<IReadOnlyList<AuditEvent>> StoredEventsAsync()
        {
            using var scope = CreateScope();

            return await scope.ServiceProvider.GetRequiredService<CoreDbContext>().AuditEvents.AsNoTracking().ToListAsync();
        }
    }
}
