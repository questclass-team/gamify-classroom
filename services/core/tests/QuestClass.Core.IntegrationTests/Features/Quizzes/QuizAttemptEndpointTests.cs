using System.Net;
using System.Text;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Features.Quizzes.StartAttempt;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Quizzes
{
    /// <summary>A student taking a quiz: starting, saving, submitting, grading and what they see afterwards.</summary>
    public sealed class QuizAttemptEndpointTests : QuizTestBase
    {
        public QuizAttemptEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Start_ShouldSendTheQuestionsWithoutTheCorrectAnswers()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);

            var response = await TryStartAsync();

            (await response.Content.ReadAsStringAsync()).ShouldNotContain("correct", Case.Insensitive);
            var sheet = await ReadAsync<QuizAttemptSheetResponse>(response, HttpStatusCode.Created);
            sheet.Questions.Select(question => question.Prompt).ShouldBe(["Ile to 2 + 2?", "Które są parzyste?"]);
            (sheet.Attempt.Number, sheet.Attempt.SubmittedAt, sheet.Attempt.Points, sheet.Attempt.TimedOut)
                .ShouldBe((1, null, null, false));
            sheet.Attempt.Deadline.ShouldBe(sheet.Attempt.StartedAt.AddMinutes(20));
            sheet.Answers.ShouldBeEmpty();
        }

        [Fact]
        public async Task Start_WhileAnAttemptIsRunning_ShouldGiveItBackWithItsAnswers()
        {
            await GivenQuizAsync();
            var started = await StartAsync();
            await SaveAnswersAsync(started, "4", "6");

            var resumed = await ReadAsync<QuizAttemptSheetResponse>(await TryStartAsync());

            resumed.Attempt.ShouldBe(started.Attempt);
            PickedTexts(resumed).ShouldBe(["4", "6"]);
            (await GetMyQuizAsync()).Attempts.Count.ShouldBe(1);
        }

        [Fact]
        public async Task Start_WithTheQuizClosingFirst_ShouldEndWhenItCloses()
        {
            var closesAt = DateTimeOffset.UtcNow.AddMinutes(10);
            await GivenQuizAsync(timeLimitMinutes: 20, closesAt: closesAt);

            (await StartAsync()).Attempt.Deadline!.Value.ShouldBe(closesAt, TimeSpan.FromMilliseconds(1));
        }

        [Theory]
        [InlineData("no questions", "Quiz.NoQuestions")]
        [InlineData("not open", "Quiz.NotOpen")]
        [InlineData("closed", "Quiz.Closed")]
        [InlineData("used up", "Quiz.NoAttemptsLeft")]
        public async Task Start_OutsideTheRules_ShouldReturn409(string @case, string title)
        {
            await GivenQuizAsync(attemptsAllowed: 1);
            var now = DateTimeOffset.UtcNow;

            switch (@case)
            {
                case "no questions":
                    await SaveQuizAsync(Settings(questions: Array.Empty<object>()));
                    break;
                case "not open":
                    await SaveQuizAsync(Settings(opensAt: now.AddHours(1)));
                    break;
                case "closed":
                    await SaveQuizAsync(Settings(closesAt: now.AddMinutes(-1)));
                    break;
                default:
                    await TakeAsync();
                    break;
            }

            (await (await TryStartAsync()).ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe(title);
        }

        [Fact]
        public async Task Start_AtTheSameMoment_ShouldStartOneAttempt()
        {
            await GivenQuizAsync();

            var responses = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => TryStartAsync()));

            responses.Count(response => response.StatusCode == HttpStatusCode.Created).ShouldBe(1);
            responses.Count(response => response.StatusCode == HttpStatusCode.OK).ShouldBe(5);
            (await GetMyQuizAsync()).Attempts.Count.ShouldBe(1);
        }

        [Theory]
        [InlineData("", 0)]
        [InlineData("4", 2)]
        [InlineData("3", 0)]
        [InlineData("4,2", 3.5)]
        [InlineData("4,2,6", 5)]
        [InlineData("4,2,5,6", 3.5)]
        [InlineData("2,5", 0)]
        public async Task Submit_ShouldGradeTheAnswers(string picked, double expected)
        {
            await GivenQuizAsync();

            var mine = await TakeAsync(picked.Split(','));

            mine.Score.ShouldBe((decimal)expected);
            var attempt = mine.Attempts.ShouldHaveSingleItem();
            (attempt.Points, attempt.TimedOut).ShouldBe(((decimal)expected, false));
            attempt.SubmittedAt.ShouldNotBeNull();
        }

        [Fact]
        public async Task Submit_ShouldReplaceTheSavedAnswers()
        {
            await GivenQuizAsync();
            var sheet = await StartAsync();
            await SaveAnswersAsync(sheet, "4", "2", "6");

            (await SubmitAsync(sheet, "3")).Score.ShouldBe(0);
        }

        [Theory]
        [InlineData("best", 5)]
        [InlineData("last", 2)]
        public async Task Score_ShouldFollowTheGradingOfTheQuiz(string grading, int expected)
        {
            await GivenQuizAsync(grading: grading);
            await TakeAsync("4", "2");
            await TakeAsync("4", "2", "6");

            var mine = await TakeAsync("4");

            mine.Score.ShouldBe(expected);
            mine.Attempts.Select(attempt => (attempt.Number, attempt.Points)).ShouldBe([(1, 3.5m), (2, 5), (3, 2)]);
            (await QuizInCourseAsync(Student)).MyResult
                .ShouldBe(new ActivityResultResponse("graded", expected, mine.Attempts[2].SubmittedAt));
        }

        [Fact]
        public async Task Course_ShouldShowNoResultWhileTheFirstAttemptRuns()
        {
            await GivenQuizAsync();
            await StartAsync();

            (await QuizInCourseAsync(Student)).MyResult.ShouldBe(new ActivityResultResponse("none", null, null));
            (await QuizInCourseAsync(Teacher)).SubmissionCounts.ShouldBe(new SubmissionCountsResponse(1, 0, 0));
            (await GetMyQuizAsync()).Score.ShouldBeNull();
        }

        [Fact]
        public async Task EndedAttempt_ShouldTakeNoMoreAnswers()
        {
            await GivenQuizAsync();
            var sheet = await StartAsync();
            await SubmitAsync(sheet, "4");

            var save = await SendAsAsync(Student, HttpMethod.Put, AttemptUrl(sheet.Attempt.Id, "/answers"), Answers(sheet, "3"));
            var submit = await TrySubmitAsync(sheet, picked: ["4", "2", "6"]);

            (await save.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Quiz.AttemptFinished");
            (await submit.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Quiz.AttemptFinished");
            (await GetMyQuizAsync()).Score.ShouldBe(2);
        }

        [Fact]
        public async Task Submit_SeveralTimesAtTheSameMoment_ShouldEndTheAttemptOnce()
        {
            await GivenQuizAsync();
            var sheet = await StartAsync();

            var responses = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => TrySubmitAsync(sheet, picked: ["4"])));

            responses.Count(response => response.StatusCode == HttpStatusCode.OK).ShouldBe(1);
            responses.Count(response => response.StatusCode == HttpStatusCode.Conflict).ShouldBe(3);
            Game.Recorded.ShouldHaveSingleItem().Points.ShouldBe(2);
        }

        [Theory]
        [InlineData("{}")]
        [InlineData("""{"answers":null}""")]
        [InlineData("""{"answers":{"pytanie":[]}}""")]
        [InlineData("""{"answers":{"01934b7e-0000-7000-8000-000000000000":[]}}""")]
        public async Task Answers_NotToThisQuiz_ShouldReturn400AndChangeNothing(string json)
        {
            await GivenQuizAsync();
            var sheet = await StartAsync();

            foreach (var (method, action) in new[] { (HttpMethod.Put, "/answers"), (HttpMethod.Post, "/submit") })
            {
                var response = await SendAsAsync(
                    Student,
                    method,
                    AttemptUrl(sheet.Attempt.Id, action),
                    new StringContent(json, Encoding.UTF8, "application/json"));

                var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
                problem.GetProperty("errors").EnumerateObject().ShouldHaveSingleItem().Name.ShouldBe("Answers");
            }

            (await GetMyQuizAsync()).Attempts.Single().SubmittedAt.ShouldBeNull();
        }

        [Fact]
        public async Task Review_ShouldShowTheAnswersTheKeyAndThePoints()
        {
            await GivenQuizAsync();
            var mine = await TakeAsync("3", "2", "6");
            mine.ReviewAvailable.ShouldBeTrue();

            var own = await ReadAsync<QuizAttemptReviewResponse>(
                await SendAsAsync(Student, HttpMethod.Get, AttemptUrl(mine.Attempts[0].Id)));
            var teachers = await ReadAsync<QuizAttemptReviewResponse>(
                await SendAsAsync(Teacher, HttpMethod.Get, $"{SetupUrl}/attempts/{mine.Attempts[0].Id}"));

            foreach (var review in new[] { own, teachers })
            {
                (review.StudentName, review.MaxPoints, review.Attempt)
                    .ShouldBe(("Katarzyna Wójcik", MaxPoints, mine.Attempts[0]));
                review.Questions.Select(question => question.Awarded).ShouldBe([0, 3]);
                review.Questions
                    .SelectMany(question => question.Options.Where(option => question.Selected.Contains(option.Id)))
                    .Select(option => (option.Text, option.Correct))
                    .ShouldBe([("3", false), ("2", true), ("6", true)]);
            }
        }

        [Fact]
        public async Task Review_OfARunningAttempt_ShouldReturn409()
        {
            await GivenQuizAsync();
            var sheet = await StartAsync();

            var own = await SendAsAsync(Student, HttpMethod.Get, AttemptUrl(sheet.Attempt.Id));
            var teachers = await SendAsAsync(Teacher, HttpMethod.Get, $"{SetupUrl}/attempts/{sheet.Attempt.Id}");

            (await own.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Quiz.AttemptRunning");
            (await teachers.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Quiz.AttemptRunning");
        }

        [Fact]
        public async Task Review_ShouldWaitForTheQuizToCloseWhenItRevealsThen()
        {
            var closesAt = new DateTimeOffset(DateTimeOffset.UtcNow.Year + 1, 12, 31, 12, 0, 0, TimeSpan.Zero);
            await GivenQuizAsync(reveal: "afterClose", closesAt: closesAt);
            var mine = await TakeAsync("4");
            var reviewUrl = AttemptUrl(mine.Attempts[0].Id);

            (mine.ReviewAvailable, mine.ReviewFrom, mine.Score).ShouldBe((false, closesAt, 2));
            (await (await SendAsAsync(Student, HttpMethod.Get, reviewUrl)).ShouldBeProblemAsync(HttpStatusCode.Forbidden))
                .Title().ShouldBe("Quiz.ReviewNotAvailable");
            (await SendAsAsync(Teacher, HttpMethod.Get, $"{SetupUrl}/attempts/{mine.Attempts[0].Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);

            await SaveQuizAsync(Settings(reveal: "afterClose", closesAt: DateTimeOffset.UtcNow.AddMinutes(-1)));

            (await SendAsAsync(Student, HttpMethod.Get, reviewUrl)).StatusCode.ShouldBe(HttpStatusCode.OK);
            var after = await GetMyQuizAsync();
            (after.ReviewAvailable, after.ReviewFrom).ShouldBe((true, null));
        }

        [Fact]
        public async Task Review_WhenTheQuizNeverReveals_ShouldReturn403ToTheStudent()
        {
            await GivenQuizAsync(reveal: "never");
            var mine = await TakeAsync("4");

            (mine.ReviewAvailable, mine.ReviewFrom, mine.Score).ShouldBe((false, null, 2));
            var response = await SendAsAsync(Student, HttpMethod.Get, AttemptUrl(mine.Attempts[0].Id));
            (await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden)).Title().ShouldBe("Quiz.ReviewNotAvailable");
        }

        [Fact]
        public async Task Results_ShouldListEveryStudentOfTheGroupByName()
        {
            await GivenQuizAsync();
            var anna = await AddUserAsync("anowak", firstName: "Anna", lastName: "Nowak");
            var left = await AddUserAsync("pzielinski", firstName: "Piotr", lastName: "Zieliński");
            await AddGroupMemberAsync(Group, anna);
            await AddGroupMemberAsync(Group, left);
            await TakeAsync("4");
            await StartAsync();
            (await TrySubmitAsync(await StartAsync(left), left, "4")).StatusCode.ShouldBe(HttpStatusCode.OK);
            (await SendAsAsync(Teacher, HttpMethod.Delete, $"/api/core/groups/{Group.Id}/students/{left.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            var results = await GetResultsAsync();

            (results.MaxPoints, results.Grading).ShouldBe((MaxPoints, "best"));
            results.Students.Select(student => (student.DisplayName, student.Score, student.Attempts.Count))
                .ShouldBe([("Anna Nowak", null, 0), ("Katarzyna Wójcik", 2, 2)]);
            results.Students[1].Attempts.Select(attempt => attempt.Points).ShouldBe([2, null]);
            (await QuizInCourseAsync(Teacher)).SubmissionCounts.ShouldBe(new SubmissionCountsResponse(2, 1, 1));
            (await GetSetupAsync()).AttemptCount.ShouldBe(3);
        }

        private static string[] PickedTexts(QuizAttemptSheetResponse sheet)
        {
            return [.. sheet.Questions.SelectMany(question => question.Options
                .Where(option => sheet.Answers[question.Id].Contains(option.Id))
                .Select(option => option.Text))];
        }
    }
}
