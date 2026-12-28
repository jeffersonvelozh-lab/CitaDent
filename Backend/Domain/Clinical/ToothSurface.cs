namespace Domain.Clinical;

/// <summary>The five faces of a tooth (RN-13).</summary>
public enum ToothSurface : byte
{
    Vestibular = 1,

    /// <summary>Also called palatal on the upper teeth.</summary>
    Lingual = 2,

    Mesial = 3,

    Distal = 4,

    /// <summary>Also called incisal on the front teeth.</summary>
    Occlusal = 5,
}
