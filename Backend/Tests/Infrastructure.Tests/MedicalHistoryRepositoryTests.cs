using Domain.Clinical;
using Infrastructure.Persistence.Repositories;
using Xunit;
using static Infrastructure.Tests.TestData;

namespace Infrastructure.Tests;

/// <summary>All data is fictitious.</summary>
public class MedicalHistoryRepositoryTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task Add_SavesAHistoryThatIsFoundByItsPatient()
    {
        var patient = NewPatient();
        var other = NewPatient();
        fixture.Save(patient, other, MedicalHistory.Create(other.Id, allergies: "Látex"));
        var history = MedicalHistory.Create(patient.Id, BloodType.OPositive, "Penicilina");

        await using (var context = fixture.CreateContext())
        {
            new MedicalHistoryRepository(context).Add(history);
            await context.SaveChangesAsync();
        }

        await using var reading = fixture.CreateContext();
        var loaded = await new MedicalHistoryRepository(reading).GetByPatientIdAsync(patient.Id);

        Assert.NotNull(loaded);
        Assert.Equal(history.Id, loaded.Id);
        Assert.Equal("Penicilina", loaded.Allergies);
    }

    [Fact]
    public async Task GetByPatientId_ReturnsATrackedHistory_SoItsChangesAreSaved()
    {
        var patient = NewPatient();
        fixture.Save(patient, MedicalHistory.Create(patient.Id, allergies: "Látex"));

        await using (var context = fixture.CreateContext())
        {
            var history = await new MedicalHistoryRepository(context).GetByPatientIdAsync(patient.Id);
            history!.Update(null, "Penicilina", null, null, null);
            await context.SaveChangesAsync();
        }

        await using var reading = fixture.CreateContext();
        var loaded = await new MedicalHistoryRepository(reading).GetByPatientIdAsync(patient.Id);
        Assert.Equal("Penicilina", loaded!.Allergies);
    }

    [Fact]
    public async Task GetByPatientId_WithoutAHistory_ReturnsNull()
    {
        var patient = NewPatient();
        fixture.Save(patient);

        await using var context = fixture.CreateContext();

        Assert.Null(await new MedicalHistoryRepository(context).GetByPatientIdAsync(patient.Id));
    }
}
